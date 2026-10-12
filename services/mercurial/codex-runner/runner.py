#!/usr/bin/env python3
"""One isolated subscription process at a time; no database or storage authority."""
import asyncio
import ctypes
import hashlib
import json
import os
from pathlib import Path
import pwd
import re
import signal
import socket
import stat
import struct
import sys
import time

TOOLS = dict(profile='get_profile', search='search_emails', message='read_email', attachment='read_attachment')
ATTACHMENT_SERVER_BUSY = re.compile(
    r'HttpResponseError: The server is busy\.\n'
    r'RequestId:(?P<request_id>[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12})\n'
    r'Time:(?P<timestamp>\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{7}Z)\n'
    r'ErrorCode:ServerBusy\n'
    r'Content: <\?xml version="1\.0" encoding="utf-8"\?>'
    r'<Error><Code>ServerBusy</Code><Message>The server is busy\.\n'
    r'RequestId:(?P=request_id)\nTime:(?P=timestamp)</Message></Error>'
)
STAGES = {'financial', 'financial-recovery', 'role', 'native-party-atom', 'visual-party'}
MAX_FRAME = 1_500_000
MAX_INPUT = 30_000_000


class RequestFailure(Exception):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def read_private(directory, name, maximum, owners):
    if not re.fullmatch(r'manifest\.json|prompt\.txt|schema\.json|image-\d{1,2}\.png', name):
        raise RequestFailure('invalid_response')
    try:
        parent = os.open(directory, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try: fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW, dir_fd=parent)
        finally: os.close(parent)
        with os.fdopen(fd, 'rb') as source:
            info = os.fstat(source.fileno())
            if not stat.S_ISREG(info.st_mode) or info.st_uid not in owners or info.st_mode & 0o227 or info.st_size > maximum:
                raise RequestFailure('invalid_response')
            result = source.read(maximum+1)
        if len(result) > maximum: raise RequestFailure('limit')
        return result
    except (OSError, ValueError):
        raise RequestFailure('invalid_response') from None


def expected_args(binding, operation):
    result = dict(link_id=binding['linkId'])
    kind = operation['kind']
    if kind == 'search':
        result.update(query=operation['query'], max_results=100)
        if operation.get('pageToken'): result['next_page_token'] = operation['pageToken']
    elif kind == 'message':
        representation = operation.get('format', 'full')
        if representation not in {'full', 'raw'}: raise RequestFailure('invalid_response')
        result.update(message_id=operation['messageId'], format=representation)
    elif kind == 'attachment': result.update(message_id=operation['messageId'], attachment_id=operation['attachmentId'])
    return result


class Runner:
    def __init__(self, config):
        self.config = config
        self.spool = Path(config['spool'])
        self.receipts = Path(config['receipts'])
        self.busy = False

    def load_job(self, job_id, digest):
        if not re.fullmatch(r'[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}', job_id) or not re.fullmatch(r'[a-f0-9]{64}', digest):
            raise RequestFailure('invalid_response')
        directory = self.spool/job_id
        try:
            info = directory.lstat()
            if not stat.S_ISDIR(info.st_mode) or info.st_uid not in self.config['allowedUids'] or info.st_mode & 0o227:
                raise RequestFailure('invalid_response')
            raw = read_private(directory, 'manifest.json', 1_000_000, self.config['allowedUids'])
            if hashlib.sha256(raw).hexdigest() != digest: raise RequestFailure('invalid_response')
            manifest = json.loads(raw)
            if manifest['version'] != 1 or manifest['kind'] not in {'inference', 'gmail'} or not 1 <= manifest['maxResultBytes'] <= 350_000:
                raise RequestFailure('invalid_response')
            if not isinstance(manifest['deadline'], (int, float)) or manifest['deadline'] <= time.time()*1000:
                raise RequestFailure('timeout')
            if len(manifest['images']) > 16: raise RequestFailure('limit')
            if manifest['kind'] == 'inference':
                if manifest['stage'] not in STAGES or not re.fullmatch('[a-f0-9]{64}', manifest['sourceHash']) or not isinstance(manifest['documentId'], str) or not 1 <= len(manifest['documentId']) <= 200:
                    raise RequestFailure('invalid_response')
            else:
                if manifest['binding'] not in self.config['bindings'] or manifest['operation']['kind'] not in TOOLS or manifest['images']:
                    raise RequestFailure('invalid_response')
                expected_args(manifest['binding'], manifest['operation'])
            inputs = []
            for entry in [manifest['prompt'], manifest['schema'], *manifest['images']]:
                content = read_private(directory, entry['file'], MAX_INPUT, self.config['allowedUids'])
                if len(content) != entry['bytes'] or hashlib.sha256(content).hexdigest() != entry['sha256']:
                    raise RequestFailure('invalid_response')
                inputs.append(content)
            if sum(map(len, inputs)) > MAX_INPUT: raise RequestFailure('limit')
            inputs[0].decode('utf-8', errors='strict')
            schema = json.loads(inputs[1])
            if not isinstance(schema, dict): raise RequestFailure('invalid_response')
            if any(not image.startswith(b'\x89PNG\r\n\x1a\n') for image in inputs[2:]): raise RequestFailure('invalid_response')
            return manifest, inputs
        except RequestFailure:
            raise
        except (KeyError, TypeError, ValueError, OSError):
            raise RequestFailure('invalid_response') from None

    def arguments(self, manifest, directory):
        args = [self.config['binary'], 'exec', '--model', 'gpt-6.1-sol', '--ephemeral', '--skip-git-repo-check',
                '--disable', 'shell_tool', '--disable', 'multi_agent', '--sandbox', 'read-only', '--json',
                '-c', 'model_reasoning_effort="max"', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
                '-c', 'apps._default.enabled=false', '-c', 'apps._default.destructive_enabled=false',
                '-c', 'apps._default.open_world_enabled=false',
                '--output-schema', str(directory/'schema.json'), '-o', str(directory/'result.json')]
        connector = self.config['connector']
        enabled = manifest['kind'] == 'gmail'
        args += ['-c', f'apps.{connector}.enabled={str(enabled).lower()}']
        if enabled:
            tool = TOOLS[manifest['operation']['kind']]
            link = manifest['binding']['linkId']
            args += ['-c', f'apps.{connector}.default_tools_enabled=false',
                     '-c', f'apps.{connector}.default_tools_approval_mode="prompt"',
                     '-c', f'apps.{connector}.destructive_enabled=false',
                     '-c', f'apps.{connector}.open_world_enabled=false',
                     '-c', f'apps.{connector}.links.{link}.default_tools_approval_mode="auto"']
            for name in TOOLS.values():
                args += ['-c', f'apps.{connector}.tools.{name}.enabled={str(name == tool).lower()}']
        for index in range(len(manifest['images'])): args += ['--image', str(directory/f'image-{index}.png')]
        return args + ['--', '-']

    def tool_event(self, event, manifest):
        item = event.get('item')
        if not isinstance(item, dict) or item.get('type') != 'mcp_tool_call': return False
        if event.get('type') != 'item.completed': return False
        if manifest['kind'] != 'gmail':
            raise RequestFailure('invalid_response')
        binding, operation = manifest['binding'], manifest['operation']
        if item.get('tool') != 'gmail.'+TOOLS[operation['kind']] or item.get('arguments') != expected_args(binding, operation):
            raise RequestFailure('invalid_response')
        result = item.get('result')
        data = result.get('structured_content') if isinstance(result, dict) else None
        error = item.get('error')
        if error is None and isinstance(data, dict): error = data.get('error')
        if item.get('status') == 'failed' or error is not None or isinstance(result, dict) and result.get('isError'):
            # Account/tool arguments are already bound above. Only an error
            # envelope, never a successful email body, can suspend the source.
            if (operation['kind'] == 'attachment' and item.get('status') == 'failed'
                    and error == 'GmailApiError: Failed to read attachment'
                    and item.get('error') in (None, 'GmailApiError: Failed to read attachment')
                    and data == {**({'error': error} if item.get('error') is None else {}),
                                 'error_code': 'FORBIDDEN', 'error_data': {
                        'type': 'google_api_error', 'code': 'RATE_LIMIT_EXCEEDED',
                        'message': 'Failed to read attachment', 'status': 'PERMISSION_DENIED',
                        'reason': 'RATE_LIMIT_EXCEEDED'}}):
                raise RequestFailure('suspended')
            encoded = json.dumps(error if error is not None else result).lower()
            if len(encoded) > MAX_FRAME: raise RequestFailure('limit')
            if re.search(r'\b(?:401|403|429|unauthenticated|unauthorized|permission_denied|resource_exhausted)\b', encoded) or any(word in encoded for word in ['authorization expired', 'authorization denied', 'quota exhausted', 'usage limit', 'limit reached']):
                raise RequestFailure('suspended')
            attachment_service_busy = operation['kind'] == 'attachment' and isinstance(error, str) and ATTACHMENT_SERVER_BUSY.fullmatch(error) is not None
            mcp_internal = operation['kind'] == 'attachment' and error == {'message': 'tool call error: tool call failed for `codex_apps/gmail.read_attachment`\n\nCaused by:\n Mcp error: -32603: Internal error'}
            if attachment_service_busy or mcp_internal:
                raise RequestFailure('network')
            if re.search(r'\b(?:500|502|503|504|unavailable|deadline_exceeded)\b', encoded) or any(word in encoded for word in ['timeout', 'timed out', 'network error', 'connection reset']):
                raise RequestFailure('network')
            raise RequestFailure('invalid_response')
        if item.get('status') != 'completed' or not isinstance(result, dict) or not isinstance(data, dict):
            raise RequestFailure('invalid_response')
        if operation['kind'] == 'profile' and (data.get('id') != binding['googleAccountId'] or str(data.get('email', '')).lower() != binding['emailAddress'].lower()):
            raise RequestFailure('suspended')
        if operation['kind'] == 'message' and data.get('id') != operation['messageId']:
            raise RequestFailure('invalid_response')
        if operation['kind'] == 'message' and operation.get('format') == 'raw':
            import base64
            raw = data.get('raw')
            if not isinstance(raw, str) or not raw or len(raw) > 1_000_000 or re.fullmatch(r'[A-Za-z0-9_-]+={0,2}', raw) is None:
                raise RequestFailure('invalid_response')
            unpadded = raw.rstrip('=')
            if len(unpadded) % 4 == 1: raise RequestFailure('invalid_response')
            decoded = base64.urlsafe_b64decode(unpadded + '=' * (-len(unpadded) % 4))
            canonical = base64.urlsafe_b64encode(decoded).decode()
            if not decoded or len(decoded) > 750_000 or raw not in {canonical, canonical.rstrip('=')}:
                raise RequestFailure('invalid_response')
        if operation['kind'] == 'attachment' and (data.get('message_id') != operation['messageId'] or data.get('attachment_id') != operation['attachmentId']):
            raise RequestFailure('invalid_response')
        return True

    async def kill_group(self, process):
        # Kill the group even after the CLI exits: a helper may still be alive.
        try: os.killpg(process.pid, signal.SIGTERM)
        except ProcessLookupError: pass
        try: await asyncio.wait_for(process.wait(), 2)
        except asyncio.TimeoutError: pass
        try: os.killpg(process.pid, signal.SIGKILL)
        except ProcessLookupError: pass
        await process.wait()

    async def run_job(self, job_id, digest, emit, cancel):
        if self.busy: raise RequestFailure('network')
        self.busy = True
        process = None
        directory = self.receipts/job_id
        created = False
        outcome = 'invalid_response'
        started = time.monotonic()
        tasks = []
        try:
            manifest, inputs = self.load_job(job_id, digest)
            directory.mkdir(mode=0o700)
            created = True
            for index, raw in enumerate(inputs):
                name = 'prompt.txt' if index == 0 else 'schema.json' if index == 1 else f'image-{index-2}.png'
                with (directory/name).open('xb') as target: target.write(raw)
                (directory/name).chmod(0o600)
            args = self.arguments(manifest, directory)
            environment = dict(HOME=self.config['home'], PATH='/usr/bin:/bin', LANG='C.UTF-8', TMPDIR=str(directory))
            stderr = (directory/'stderr').open('xb')
            stderr.close()
            # STDERR is bounded below alongside stdout; never emit private payloads.
            process = await asyncio.create_subprocess_exec(*args, cwd=directory, env=environment, stdin=asyncio.subprocess.PIPE,
                stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, start_new_session=True, limit=MAX_FRAME+1)
            completed = False
            tool_count = 0
            private_bytes = 0
            async def consume():
                nonlocal completed, tool_count, private_bytes
                with (directory/'events.jsonl').open('xb') as capture:
                    while True:
                        try: line = await process.stdout.readline()
                        except (ValueError, asyncio.LimitOverrunError): raise RequestFailure('limit') from None
                        if not line: break
                        private_bytes += len(line)
                        if private_bytes > 12_000_000 or len(line) > MAX_FRAME: raise RequestFailure('limit')
                        capture.write(line)
                        try: event = json.loads(line)
                        except ValueError: raise RequestFailure('invalid_response') from None
                        if not isinstance(event, dict): raise RequestFailure('invalid_response')
                        if event.get('type') == 'turn.completed':
                            if completed: raise RequestFailure('invalid_response')
                            completed = True
                        if event.get('type') in {'error', 'turn.failed'}:
                            text = json.dumps(event).lower()
                            raise RequestFailure('suspended' if any(word in text for word in ['auth', 'quota', 'limit reached', 'usage limit', 'unauthorized', '429', '401', '403']) else 'network')
                        item = event.get('item', {})
                        if isinstance(item, dict) and item.get('type') == 'mcp_tool_call' and event.get('type') == 'item.completed':
                            if completed or not self.tool_event(event, manifest) or tool_count:
                                raise RequestFailure('invalid_response')
                            tool_count += 1
                            await emit('tool', event)
                        if isinstance(item, dict) and item.get('type') in {'command_execution', 'web_search', 'file_change'}:
                            raise RequestFailure('invalid_response')
                code = await process.wait()
                if code != 0: raise RequestFailure('network')
                if not completed or manifest['kind'] == 'gmail' and tool_count != 1: raise RequestFailure('incomplete')
                result = directory/'result.json'
                raw = read_private_result(result, manifest['maxResultBytes'])
                try: return json.loads(raw)
                except ValueError: raise RequestFailure('invalid_response') from None
            async def input_prompt():
                process.stdin.write(inputs[0])
                await process.stdin.drain()
                process.stdin.close()
            async def consume_stderr():
                total = 0
                with (directory/'stderr').open('wb') as capture:
                    while True:
                        raw = await process.stderr.read(8192)
                        if not raw: return
                        total += len(raw)
                        if total > 1_000_000: raise RequestFailure('limit')
                        capture.write(raw)
            async def execute():
                output, _, _ = await asyncio.gather(consume(), input_prompt(), consume_stderr())
                return output
            task = asyncio.create_task(execute())
            cancelled = asyncio.create_task(cancel.wait())
            tasks = [task, cancelled]
            seconds = min(480, (manifest['deadline']/1000)-time.time())
            done, _ = await asyncio.wait(tasks, timeout=max(0, seconds), return_when=asyncio.FIRST_COMPLETED)
            if cancelled in done or task not in done: raise RequestFailure('timeout')
            result = await task
            outcome = 'success'
            return result
        except RequestFailure as error:
            outcome = error.code
            raise
        except (OSError, ValueError, KeyError, TypeError):
            raise RequestFailure('invalid_response') from None
        finally:
            if process is not None: await self.kill_group(process)
            for task in tasks:
                if not task.done(): task.cancel()
            if tasks: await asyncio.gather(*tasks, return_exceptions=True)
            if created and directory.is_dir() and not directory.is_symlink():
                receipt = dict(version=1, jobId=job_id, requestHash=digest, provider='codex-subscription', model='gpt-6.1-sol', effort='max', outcome=outcome, elapsedMs=round((time.monotonic()-started)*1000))
                (directory/'receipt.json').write_text(json.dumps(receipt))
                for file in directory.iterdir():
                    if file.is_file() and not file.is_symlink(): file.chmod(0o600)
            self.busy = False

    async def handle(self, reader, writer):
        cancel = asyncio.Event()
        job_id = digest = None
        sequence = 0
        monitor = None
        try:
            connection = writer.get_extra_info('socket')
            if sys.platform.startswith('linux'):
                _, uid, _ = struct.unpack('3i', connection.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
            else:
                uid_value, gid_value = ctypes.c_uint(), ctypes.c_uint()
                getpeereid = ctypes.CDLL(None, use_errno=True).getpeereid
                getpeereid.argtypes = [ctypes.c_int, ctypes.POINTER(ctypes.c_uint), ctypes.POINTER(ctypes.c_uint)]
                if getpeereid(connection.fileno(), ctypes.byref(uid_value), ctypes.byref(gid_value)) != 0:
                    raise RequestFailure('invalid_response')
                uid = uid_value.value
            if uid not in self.config['allowedUids']: raise RequestFailure('invalid_response')
            raw = await asyncio.wait_for(reader.readline(), 5)
            if len(raw) > 1024: raise RequestFailure('limit')
            initial = json.loads(raw)
            if set(initial) != {'version', 'jobId', 'requestHash'} or initial['version'] != 1: raise RequestFailure('invalid_response')
            job_id, digest = initial['jobId'], initial['requestHash']
            async def emit(kind, value):
                nonlocal sequence
                sequence += 1
                frame = dict(version=1, jobId=job_id, requestHash=digest, sequence=sequence, type=kind)
                frame['event' if kind == 'tool' else 'result'] = value
                raw = (json.dumps(frame, ensure_ascii=False)+'\n').encode()
                if len(raw) > MAX_FRAME: raise RequestFailure('limit')
                writer.write(raw)
                await writer.drain()
            async def disconnect():
                await reader.read(1)
                cancel.set()
            monitor = asyncio.create_task(disconnect())
            result = await self.run_job(job_id, digest, emit, cancel)
            if not cancel.is_set(): await emit('result', result)
        except (RequestFailure, ValueError, KeyError, TypeError, OSError, asyncio.TimeoutError) as error:
            if job_id and digest and not cancel.is_set():
                try:
                    writer.write((json.dumps(dict(version=1, jobId=job_id, requestHash=digest, sequence=sequence+1, type='error', code=error.code if isinstance(error, RequestFailure) else 'invalid_response'))+'\n').encode())
                    await writer.drain()
                except OSError: pass
        finally:
            if monitor:
                monitor.cancel()
                await asyncio.gather(monitor, return_exceptions=True)
            writer.close()
            await writer.wait_closed()

    async def start_server(self, path):
        if Path(path).exists() or Path(path).is_symlink():
            if not stat.S_ISSOCK(Path(path).lstat().st_mode): raise RequestFailure('invalid_response')
            Path(path).unlink()
        server = await asyncio.start_unix_server(self.handle, path=path, limit=1025)
        Path(path).chmod(0o660)
        return server


def read_private_result(path, maximum):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, 'rb') as source:
        info = os.fstat(source.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_size > maximum:
            raise RequestFailure('limit')
        raw = source.read(maximum+1)
    if len(raw) > maximum: raise RequestFailure('limit')
    return raw


async def main(config_path):
    path = Path(config_path)
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or info.st_uid != 0 or info.st_mode & 0o227:
        raise RequestFailure('invalid_response')
    config = json.loads(path.read_text())
    if config['home'] != pwd.getpwuid(os.geteuid()).pw_dir or not re.fullmatch('connector_[a-zA-Z0-9_]+', config['connector']):
        raise RequestFailure('invalid_response')
    if len(config['bindings']) != 2 or any(not re.fullmatch('link_[a-zA-Z0-9_]+', b['linkId']) for b in config['bindings']):
        raise RequestFailure('invalid_response')
    os.umask(0o077)
    runner = Runner(config)
    server = await runner.start_server(config['socket'])
    async with server: await server.serve_forever()


if __name__ == '__main__':
    try: asyncio.run(main(sys.argv[1]))
    except (RequestFailure, OSError, ValueError, KeyError, IndexError):
        print('codex_runner_configuration_failed', file=sys.stderr)
        sys.exit(1)
