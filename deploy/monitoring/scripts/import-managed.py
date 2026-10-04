#!/usr/bin/env python3
"""Import the untrusted Docker copy archive without extracting its filesystem entries."""
import io
import json
import os
import re
import stat
import subprocess
import sys
import tarfile
import tempfile

MAX_CONTENT = 65536
MAX_ARCHIVE = 131072


def object_without_duplicates(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('duplicate manifest field')
        result[key] = value
    return result


def positive_id(value):
    return type(value) is int and 0 < value <= 9007199254740991


def validate(content):
    manifest = json.loads(content, object_pairs_hook=object_without_duplicates)
    if (type(manifest) is not dict or
            not {'monitorIds', 'configurationSha256'} <= manifest.keys() or
            not manifest.keys() <= {'monitorIds', 'notificationId', 'configurationSha256'}):
        raise ValueError('invalid manifest fields')
    ids = manifest['monitorIds']
    if (type(ids) is not dict or not ids or
            any(not re.fullmatch(r'[a-zA-Z0-9_-]{1,128}', key) or not positive_id(value)
                for key, value in ids.items())):
        raise ValueError('invalid monitor identities')
    if 'notificationId' in manifest and not positive_id(manifest['notificationId']):
        raise ValueError('invalid notification identity')
    fingerprint = manifest['configurationSha256']
    if type(fingerprint) is not str or not re.fullmatch(r'[a-f0-9]{64}', fingerprint):
        raise ValueError('invalid configuration fingerprint')


def import_managed(container, state):
    # common.sh already confines the runtime root. Pin the destination directory
    # too: replacement never opens managed.json, including an existing symlink.
    if not os.path.isabs(state) or os.path.realpath(state) != state:
        raise ValueError('unsafe state directory')
    directory = os.open(state, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        info = os.fstat(directory)
        if info.st_uid != 0 or stat.S_IMODE(info.st_mode) & 0o022:
            raise ValueError('unsafe state ownership')
        with tempfile.TemporaryDirectory(prefix='manifest.', dir=state) as stage:
            os.chmod(stage, 0o700)
            # Do not docker-cp/extract attacker-controlled links, devices, or
            # ownership on the host. Bound the complete archive before parsing,
            # including PAX metadata, and retain no untrusted path names.
            with subprocess.Popen(['docker', 'cp', container + ':/app/data/.lpst-client/managed.json', '-'],
                                  stdout=subprocess.PIPE) as child:
                try:
                    archive_bytes = child.stdout.read(MAX_ARCHIVE + 1)
                    if len(archive_bytes) > MAX_ARCHIVE:
                        raise ValueError('manifest archive too large')
                    if child.wait() != 0:
                        raise ValueError('container copy failed')
                finally:
                    if child.poll() is None:
                        child.kill()
                        child.wait()
            with tarfile.open(fileobj=io.BytesIO(archive_bytes), mode='r:') as archive:
                members = archive.getmembers()
                if (len(members) != 1 or members[0].name != 'managed.json' or
                        not members[0].isreg() or not 0 < members[0].size <= MAX_CONTENT):
                    raise ValueError('unsafe manifest archive')
                content = archive.extractfile(members[0]).read(MAX_CONTENT + 1)
                if len(content) != members[0].size:
                    raise ValueError('incomplete manifest')
            validate(content)
            candidate = os.path.join(stage, 'validated.json')
            fd = os.open(candidate, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
            with os.fdopen(fd, 'wb') as output:
                output.write(content)
                output.flush()
                os.fchmod(output.fileno(), 0o600)
                os.fsync(output.fileno())
            os.replace(candidate, 'managed.json', dst_dir_fd=directory)
            os.fsync(directory)
    finally:
        os.close(directory)


if __name__ == '__main__':
    try:
        if len(sys.argv) != 3 or not re.fullmatch(r'[a-zA-Z0-9_-]+', sys.argv[1]):
            raise ValueError('invalid import invocation')
        import_managed(sys.argv[1], sys.argv[2])
    except Exception:
        print('Managed manifest import failed', file=sys.stderr)
        sys.exit(1)
