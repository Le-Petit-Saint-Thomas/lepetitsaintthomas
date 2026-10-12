import asyncio
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import signal
import tempfile
import time
import unittest
import uuid

try:
    from runner import Runner, RequestFailure, expected_args
except ImportError:
    Runner = None
    class RequestFailure(RuntimeError): pass


class RunnerTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.spool = self.root / 'spool'
        self.spool.mkdir()
        self.receipts = self.root / 'receipts'
        self.receipts.mkdir()
        self.binary = self.root / 'codex'
        self.binding = dict(mailboxId='mailbox', establishmentId='tenant', ownerUserId='owner',
                            googleAccountId='google', emailAddress='owner@example.invalid', linkId='link_test')

    def tearDown(self):
        self.temp.cleanup()

    def runner(self):
        self.assertIsNotNone(Runner, 'isolated runner is missing')
        return Runner(dict(binary=str(self.binary), home=str(self.root), spool=str(self.spool),
                           receipts=str(self.receipts), connector='connector_test', bindings=[self.binding],
                           allowedUids=[os.getuid()]))

    def child(self, body):
        self.binary.write_text('#!/usr/bin/env python3\nimport json,os,pathlib,subprocess,sys,time\n'
                               'args=sys.argv[1:]\nprompt=sys.stdin.read()\n' + body + '\n')
        self.binary.chmod(0o755)

    def job(self, kind='inference', prompt='native source', timeout=3, operation=None):
        job_id = str(uuid.uuid4())
        directory = self.spool / job_id
        directory.mkdir()
        def save(name, data):
            raw = data.encode()
            (directory / name).write_bytes(raw)
            (directory / name).chmod(0o440)
            return dict(file=name, sha256=hashlib.sha256(raw).hexdigest(), bytes=len(raw))
        manifest = dict(version=1, kind=kind, deadline=int((time.time()+timeout)*1000), maxResultBytes=20000,
                        prompt=save('prompt.txt', prompt), schema=save('schema.json', json.dumps(dict(type='object'))),
                        images=[], documentId='doc', sourceHash='a'*64, stage='financial')
        if kind == 'gmail':
            manifest.update(binding=self.binding, operation=operation or dict(kind='profile'))
        raw = json.dumps(manifest).encode()
        (directory/'manifest.json').write_bytes(raw)
        (directory/'manifest.json').chmod(0o440)
        directory.chmod(0o550)
        return job_id, hashlib.sha256(raw).hexdigest()

    async def emit(self, kind, value):
        pass

    async def test_complete_event_required(self):
        for final, exit_code in [(False, 0), (True, 1)]:
            self.child("pathlib.Path(args[args.index('-o')+1]).write_text('{\"complete\":true}')\n"
                       + ("print(json.dumps({'type':'turn.completed'}),flush=True)\n" if final else '')
                       + f'sys.exit({exit_code})')
            with self.assertRaises(RequestFailure):
                await self.runner().run_job(*self.job(), self.emit, asyncio.Event())

    async def test_stdin_prompt_preserves_long_input_and_filters_environment(self):
        self.child("pathlib.Path(args[args.index('-o')+1]).write_text(json.dumps({'length':len(prompt),'args':args,'secret':os.environ.get('DATABASE_URL')}))\n"
                   "print(json.dumps({'type':'turn.completed','usage':{'input_tokens':10,'output_tokens':5}}),flush=True)")
        os.environ['DATABASE_URL'] = 'synthetic-secret'
        try:
            result = await self.runner().run_job(*self.job(prompt='source '*40000), self.emit, asyncio.Event())
        finally:
            os.environ.pop('DATABASE_URL', None)
        self.assertEqual(result['length'], 280000)
        self.assertIsNone(result['secret'])
        self.assertEqual(result['args'][-2:], ['--', '-'])
        self.assertIn('gpt-6.1-sol', result['args'])
        self.assertIn('shell_tool', result['args'])
        self.assertIn('multi_agent', result['args'])
        self.assertIn('apps._default.enabled=false', result['args'])

    async def test_wrong_account_or_operation_rejected(self):
        self.child("print(json.dumps({'type':'item.completed','item':{'type':'mcp_tool_call','status':'completed','tool':'gmail.get_profile','arguments':{'link_id':'foreign'},'result':{'structured_content':{'id':'google','email':'owner@example.invalid'}}}}),flush=True)\n"
                   "pathlib.Path(args[args.index('-o')+1]).write_text('{}')\nprint(json.dumps({'type':'turn.completed'}),flush=True)")
        observed = []
        async def emit(kind, value): observed.append(value)
        with self.assertRaises(RequestFailure):
            await self.runner().run_job(*self.job(kind='gmail'), emit, asyncio.Event())
        self.assertEqual(observed, [])

    def test_search_continuation_binds_exact_current_connector_arguments(self):
        operation=dict(kind='search',query='has:attachment filename:pdf',pageToken='opaque-next-page')
        expected=dict(link_id='link_test',query=operation['query'],max_results=100,next_page_token=operation['pageToken'])
        self.assertEqual(expected_args(self.binding,operation),expected)
        manifest=dict(kind='gmail',binding=self.binding,operation=operation)
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='completed',tool='gmail.search_emails',arguments=expected,result=dict(structured_content=dict(emails=[],next_page_token='following-page'))))
        self.assertTrue(self.runner().tool_event(event,manifest))
        invalid=[dict(expected,link_id='foreign'),dict(expected,query='foreign'),dict(expected,max_results=101),dict(expected,next_page_token='foreign'),dict(expected,page_token='opaque-next-page')]
        invalid.append(dict(link_id='link_test',query=operation['query'],max_results=100,page_token=operation['pageToken']))
        invalid.append(dict(link_id='link_test',query=operation['query'],max_results=100))
        for arguments in invalid:
            with self.subTest(arguments=arguments):
                event['item']['arguments']=arguments
                with self.assertRaises(RequestFailure) as error:self.runner().tool_event(event,manifest)
                self.assertEqual(error.exception.code,'invalid_response')

    async def test_paginated_search_emits_one_bound_current_connector_event(self):
        operation=dict(kind='search',query='has:attachment filename:pdf',pageToken='opaque-next-page')
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='completed',tool='gmail.search_emails',arguments=dict(link_id='link_test',query=operation['query'],max_results=100,next_page_token=operation['pageToken']),result=dict(structured_content=dict(emails=[],next_page_token=None))))
        self.child('print('+repr(json.dumps(event))+',flush=True)\n'
                   "pathlib.Path(args[args.index('-o')+1]).write_text('{\"done\":true}')\nprint(json.dumps({'type':'turn.completed'}),flush=True)")
        observed=[]
        async def emit(kind,value):observed.append((kind,value))
        result=await self.runner().run_job(*self.job(kind='gmail',operation=operation),emit,asyncio.Event())
        self.assertEqual(result,dict(done=True))
        self.assertEqual(observed,[('tool',event)])

    def test_raw_message_binds_representation_and_bounded_complete_bytes(self):
        import base64
        operation=dict(kind='message',messageId='synthetic-message',format='raw')
        args=dict(link_id='link_test',message_id=operation['messageId'],format='raw')
        self.assertEqual(expected_args(self.binding,operation),args)
        raw=base64.urlsafe_b64encode(b'Message-ID: <synthetic@example.invalid>\r\n\r\ncomplete source').decode().rstrip('=')
        manifest=dict(kind='gmail',binding=self.binding,operation=operation)
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='completed',tool='gmail.read_email',arguments=args,result=dict(structured_content=dict(id=operation['messageId'],raw=raw))))
        self.assertTrue(self.runner().tool_event(event,manifest))
        for size in [1,2,3]:
            padded=base64.urlsafe_b64encode(b'A'*size).decode()
            for value in [padded,padded.rstrip('=')]:
                event['item']['result']['structured_content']=dict(id=operation['messageId'],raw=value)
                self.assertTrue(self.runner().tool_event(event,manifest))
        for value in ['AB==','AA=','AAA==','AAAA=','AA===']:
            event['item']['result']['structured_content']=dict(id=operation['messageId'],raw=value)
            with self.assertRaises(RequestFailure):self.runner().tool_event(event,manifest)
        for data in [dict(id='foreign',raw=raw),dict(id=operation['messageId'],raw=None),dict(id=operation['messageId'],raw='!invalid!'),dict(id=operation['messageId'],raw='A'),dict(id=operation['messageId'],raw=base64.urlsafe_b64encode(b'x'*750001).decode().rstrip('='))]:
            with self.subTest(data_size=len(str(data.get('raw')))):
                event['item']['result']['structured_content']=data
                with self.assertRaises(RequestFailure):self.runner().tool_event(event,manifest)
        event['item']['result']['structured_content']=dict(id=operation['messageId'],raw=raw)
        event['item']['arguments']=dict(args,format='full')
        with self.assertRaises(RequestFailure):self.runner().tool_event(event,manifest)

    async def test_bound_attachment_service_failures_are_retryable_without_changing_auth_classification(self):
        operation=dict(kind='attachment',messageId='synthetic-message',attachmentId='synthetic-locator')
        manifest=dict(kind='gmail',binding=self.binding,operation=operation)
        service_busy=('HttpResponseError: The server is busy.\n'
                      'RequestId:00000000-0000-0000-0000-000000000000\n'
                      'Time:2026-01-01T00:00:00.0000000Z\n'
                      'ErrorCode:ServerBusy\n'
                      'Content: <?xml version="1.0" encoding="utf-8"?>'
                      '<Error><Code>ServerBusy</Code><Message>The server is busy.\n'
                      'RequestId:00000000-0000-0000-0000-000000000000\n'
                      'Time:2026-01-01T00:00:00.0000000Z</Message></Error>')
        mcp_internal=('tool call error: tool call failed for `codex_apps/gmail.read_attachment`\n\n'
                      'Caused by:\n Mcp error: -32603: Internal error')
        alternate_busy=(service_busy.replace('00000000-0000-0000-0000-000000000000',
                                            '12345678-1234-abcd-9876-abcdef123456')
                                    .replace('2026-01-01T00:00:00.0000000Z',
                                             '2026-10-12T03:00:00.1234567Z'))
        for failure,expected in [
            (dict(result=dict(structured_content=dict(error=service_busy,error_code='UNKNOWN'))),'network'),
            (dict(error=alternate_busy),'network'),
            (dict(error=dict(message=mcp_internal)),'network'),
            (dict(error=dict(code=401,message='ServerBusy')),'suspended'),
            (dict(error=dict(code=401,message=mcp_internal)),'suspended'),
            (dict(error=dict(message='Unrecognized attachment failure')),'invalid_response'),
            (dict(error=dict(code='UNKNOWN',message=mcp_internal)),'invalid_response'),
            (dict(error=dict(message=mcp_internal+'; another failure')),'invalid_response'),
            (dict(error=dict(message='failure quoted "'+mcp_internal+'"')),'invalid_response'),
            (dict(error=dict(message='tool call failed: Mcp error: -32603: Internal error')),'invalid_response'),
            (dict(result=dict(structured_content=dict(error=f'Failure quoted "{service_busy}"'))),'invalid_response'),
            (dict(error=service_busy.replace('Time:2026-01-01T00:00:00.0000000Z</Message>',
                                             'Time:2026-01-01T00:00:01.0000000Z</Message>')),'invalid_response'),
            (dict(result=dict(structured_content=dict(error='HttpResponseError: The server is busy. ErrorCode:ServerBusy\n<Error><Code>ServerBusy</Code><Message>The server is busy.</Message></Error>'))),'invalid_response'),
        ]:
            event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='failed',tool='gmail.read_attachment',arguments=dict(link_id='link_test',message_id=operation['messageId'],attachment_id=operation['attachmentId']),**failure))
            with self.subTest(failure=failure):
                with self.assertRaises(RequestFailure) as error:self.runner().tool_event(event,manifest)
                self.assertEqual(error.exception.code,expected)
            event['item']['arguments']['link_id']='foreign'
            with self.assertRaises(RequestFailure) as error:self.runner().tool_event(event,manifest)
            self.assertEqual(error.exception.code,'invalid_response')
        for kind,tool,args in [('profile','gmail.get_profile',dict(link_id='link_test')),
                               ('message','gmail.read_email',dict(link_id='link_test',message_id='synthetic-message',format='full'))]:
            for failure in [dict(error=dict(message=mcp_internal)),
                            dict(result=dict(structured_content=dict(error=service_busy)))]:
                event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='failed',tool=tool,arguments=args,**failure))
                with self.subTest(kind=kind,failure=failure):
                    with self.assertRaises(RequestFailure) as error:self.runner().tool_event(event,dict(kind='gmail',binding=self.binding,operation=dict(kind=kind,messageId='synthetic-message')))
                    self.assertEqual(error.exception.code,'invalid_response')

    async def test_bound_google_attachment_rate_limit_suspends_only_for_complete_envelope(self):
        operation=dict(kind='attachment',messageId='synthetic-message',attachmentId='synthetic-locator')
        manifest=dict(kind='gmail',binding=self.binding,operation=operation)
        data=dict(type='google_api_error',code='RATE_LIMIT_EXCEEDED',message='Failed to read attachment',
                  status='PERMISSION_DENIED',reason='RATE_LIMIT_EXCEEDED')
        envelope=dict(error_code='FORBIDDEN',error_data=data)
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='failed',
            tool='gmail.read_attachment',arguments=expected_args(self.binding,operation),
            error='GmailApiError: Failed to read attachment',result=dict(structured_content=envelope)))

        self.child('print('+repr(json.dumps(event))+',flush=True)')
        emitted=[]
        async def emit(kind,value):emitted.append((kind,value))
        with self.assertRaises(RequestFailure) as failure:
            await self.runner().run_job(*self.job(kind='gmail',operation=operation),emit,asyncio.Event())
        self.assertEqual(failure.exception.code,'suspended')
        self.assertEqual(emitted,[])

        for change in [dict(error_code='UNKNOWN'),dict(error_data=dict(data,code='UNKNOWN')),
                       dict(error_data=dict(data,reason='UNKNOWN')),
                       dict(error_data=dict(data,type='unknown')),
                       dict(error_data=dict(data,status='UNKNOWN')),
                       dict(error_data=dict(data,message='unsupported_attachment_type')),
                       dict(error_data=None),dict(error_code='FORBIDDEN',error_data={})]:
            with self.subTest(change=change):
                event['item']['result']['structured_content']=dict(envelope,**change)
                with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
                self.assertEqual(failure.exception.code,'invalid_response')
        event['item']['result']['structured_content']=envelope
        event['item']['tool']='gmail.read_email'
        with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
        self.assertEqual(failure.exception.code,'invalid_response')
        event['item']['tool']='gmail.read_attachment'
        for arguments in [dict(event['item']['arguments'],link_id='foreign'),
                          dict(event['item']['arguments'],message_id='foreign'),
                          dict(event['item']['arguments'],attachment_id='foreign')]:
            with self.subTest(arguments=arguments):
                event['item']['arguments']=arguments
                with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
                self.assertEqual(failure.exception.code,'invalid_response')

    async def test_bound_google_attachment_rate_limit_inside_structured_content_suspends(self):
        operation=dict(kind='attachment',messageId='synthetic-message',attachmentId='synthetic-locator')
        manifest=dict(kind='gmail',binding=self.binding,operation=operation)
        error='GmailApiError: Failed to read attachment'
        data=dict(type='google_api_error',code='RATE_LIMIT_EXCEEDED',message='Failed to read attachment',
                  status='PERMISSION_DENIED',reason='RATE_LIMIT_EXCEEDED')
        envelope=dict(error=error,error_code='FORBIDDEN',error_data=data)
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='failed',
            tool='gmail.read_attachment',arguments=expected_args(self.binding,operation),
            result=dict(structured_content=envelope)))

        self.child('print('+repr(json.dumps(event))+',flush=True)')
        emitted=[]
        async def emit(kind,value):emitted.append((kind,value))
        job_id,digest=self.job(kind='gmail',operation=operation)
        with self.assertRaises(RequestFailure) as failure:
            await self.runner().run_job(job_id,digest,emit,asyncio.Event())
        self.assertEqual(failure.exception.code,'suspended')
        self.assertEqual(emitted,[])
        self.assertEqual(json.loads((self.receipts/job_id/'receipt.json').read_text())['outcome'],'suspended')

        for change in [dict(error='Other failure'),dict(extra='unexpected'),
                       dict(error_data=dict(data,reason='UNKNOWN'))]:
            with self.subTest(change=change):
                event['item']['result']['structured_content']=dict(envelope,**change)
                with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
                self.assertEqual(failure.exception.code,'invalid_response')
        event['item']['result']['structured_content']=envelope
        event['item']['error']='Other failure'
        with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
        self.assertEqual(failure.exception.code,'invalid_response')
        del event['item']['error']
        for field in ['tool','link_id','message_id','attachment_id']:
            original=event['item']['tool'] if field == 'tool' else event['item']['arguments'][field]
            if field == 'tool':event['item']['tool']='gmail.read_email'
            else:event['item']['arguments'][field]='foreign'
            with self.subTest(field=field):
                with self.assertRaises(RequestFailure) as failure:self.runner().tool_event(event,manifest)
                self.assertEqual(failure.exception.code,'invalid_response')
            if field == 'tool':event['item']['tool']=original
            else:event['item']['arguments'][field]=original

    async def test_successful_email_text_cannot_be_classified_as_a_service_failure(self):
        operation=dict(kind='message',messageId='synthetic-message')
        event=dict(type='item.completed',item=dict(type='mcp_tool_call',status='completed',tool='gmail.read_email',arguments=dict(link_id='link_test',message_id=operation['messageId'],format='full'),result=dict(structured_content=dict(id=operation['messageId'],body='HttpResponseError: ErrorCode:ServerBusy Mcp error: -32603: Internal error 401'))))
        self.assertTrue(self.runner().tool_event(event,dict(kind='gmail',binding=self.binding,operation=operation)))

    async def test_bound_gmail_tool_authorization_and_quota_errors_suspend(self):
        failures = [
            dict(status='failed', error=dict(code=401, message='Authorization expired')),
            dict(status='completed', result=dict(isError=True, content=[dict(type='text', text='HTTP 403: authorization denied')])),
            dict(status='completed', result=dict(isError=True, structured_content=dict(error=dict(status=429, message='Quota exhausted')))),
            dict(status='completed', result=dict(structured_content=dict(error=dict(code='UNAUTHENTICATED')))),
        ]
        for failure in failures:
            event=dict(type='item.completed',item=dict(type='mcp_tool_call',tool='gmail.get_profile',arguments=dict(link_id='link_test'),**failure))
            self.child('print('+repr(json.dumps(event))+',flush=True)')
            with self.subTest(failure=failure):
                with self.assertRaises(RequestFailure) as error:
                    await self.runner().run_job(*self.job(kind='gmail'),self.emit,asyncio.Event())
                self.assertEqual(error.exception.code,'suspended')
        event['item']['arguments']['link_id']='foreign'
        manifest=dict(kind='gmail',binding=self.binding,operation=dict(kind='profile'))
        with self.assertRaises(RequestFailure) as error:self.runner().tool_event(event,manifest)
        self.assertEqual(error.exception.code,'invalid_response')

    async def test_attachment_event_precedes_final_turn(self):
        self.child("print(json.dumps({'type':'item.completed','item':{'type':'mcp_tool_call','status':'completed','tool':'gmail.get_profile','arguments':{'link_id':'link_test'},'result':{'structured_content':{'id':'google','email':'owner@example.invalid'}}}}),flush=True)\n"
                   "time.sleep(.1)\npathlib.Path(args[args.index('-o')+1]).write_text('{}')\nprint(json.dumps({'type':'turn.completed'}),flush=True)")
        observed = asyncio.Event()
        async def emit(kind, value): observed.set()
        task = asyncio.create_task(self.runner().run_job(*self.job(kind='gmail'), emit, asyncio.Event()))
        await asyncio.wait_for(observed.wait(), 2)
        self.assertFalse(task.done())
        await task

    async def test_private_artifacts_reject_symlinks(self):
        self.child("raise RuntimeError('must not launch')")
        job_id, digest = self.job()
        directory = self.spool/job_id
        directory.chmod(0o750)
        original = directory/'prompt.txt'
        original.unlink()
        original.symlink_to(self.binary)
        with self.assertRaises(RequestFailure):
            await self.runner().run_job(job_id, digest, self.emit, asyncio.Event())

    def sleeping_child(self):
        self.child("helper=subprocess.Popen([sys.executable,'-c','import time; time.sleep(60)'])\n"
                   "pathlib.Path('pids.json').write_text(json.dumps([os.getpid(),helper.pid]))\ntime.sleep(60)")

    async def pids(self, job_id):
        file = self.receipts/job_id/'pids.json'
        for _ in range(150):
            if file.exists(): return json.loads(file.read_text())
            await asyncio.sleep(.02)
        self.fail('child did not start')

    def assert_dead(self, pids):
        for pid in pids:
            try:
                os.kill(pid, 0)
            except ProcessLookupError:
                continue
            # A terminated helper can await adoption/reaping by init on Linux.
            stat = Path(f'/proc/{pid}/stat')
            if stat.exists() and stat.read_text().split()[2] == 'Z': continue
            self.fail(f'process {pid} survived cancellation')

    async def test_cancel_kills_child_and_helper(self):
        self.sleeping_child()
        job_id, digest = self.job(timeout=5)
        cancel = asyncio.Event()
        task = asyncio.create_task(self.runner().run_job(job_id, digest, self.emit, cancel))
        pids = await self.pids(job_id)
        cancel.set()
        with self.assertRaises(RequestFailure): await task
        await asyncio.sleep(.1)
        self.assert_dead(pids)

    async def test_socket_disconnect_cancels_job(self):
        self.sleeping_child()
        runner = self.runner()
        job_id, digest = self.job(timeout=5)
        socket = str(self.root/'socket')
        server = await runner.start_server(socket)
        try:
            reader, writer = await asyncio.open_unix_connection(socket)
            writer.write((json.dumps(dict(version=1, jobId=job_id, requestHash=digest))+'\n').encode())
            await writer.drain()
            pids = await self.pids(job_id)
            writer.close()
            await writer.wait_closed()
            for _ in range(100):
                if not runner.busy: break
                await asyncio.sleep(.02)
            self.assertFalse(runner.busy)
            self.assert_dead(pids)
        finally:
            server.close()
            await server.wait_closed()

if __name__ == '__main__': unittest.main()
