"""Strict configuration and no-follow private credential reads."""
import json
import os
from pathlib import Path
import re
import stat

REPOSITORY = 'Le-Petit-Saint-Thomas/lepetitsaintthomas'
POOL_LIMITS = {'build': (('cx33', 'cpx32'), 2, 5400), 'control': (('cx23', 'cpx22'), 1, 2700)}
STARTUP_SECONDS = 900
LABELS = {'managed-by': 'lpst-runners', 'repository': 'lpst-monorepo'}
NAME_PATTERN = re.compile(r'^lpst-ci-(build|control)-[0-9a-f]{16}$')


def trusted_parents(path):
    path = Path(path).absolute()
    if path.resolve(strict=True) != path:
        raise ValueError('private inputs cannot contain symlink components')
    for index, parent in enumerate([path.parent, *path.parent.parents]):
        metadata = parent.lstat()
        writable = metadata.st_mode & 0o022
        # A trusted child directory is protected by a root/operator-owned sticky
        # ancestor such as /tmp. The immediate parent must never be writable.
        unsafe_write = writable and (index == 0 or not metadata.st_mode & stat.S_ISVTX)
        if not stat.S_ISDIR(metadata.st_mode) or metadata.st_uid not in {0, os.geteuid()} or unsafe_write:
            raise ValueError('private input ancestry must be trusted and not replaceable')
    return path


def read_private(path):
    path = trusted_parents(path)
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, encoding='utf-8') as source:
        metadata = os.fstat(source.fileno())
        if not stat.S_ISREG(metadata.st_mode) or metadata.st_uid not in {0, os.geteuid()} or metadata.st_mode & 0o077:
            raise ValueError('credential/configuration file must be private and owned by the operator')
        text = source.read(65537)
        if len(text) > 65536 or not text.strip():
            raise ValueError('invalid private file size')
        return text.strip()


def validate_config(config):
    keys = {'repository', 'githubTokenFile', 'hcloudTokenFile', 'stateDirectory', 'location', 'pollSeconds', 'pools'}
    if not isinstance(config, dict) or set(config) != keys or config['repository'] != REPOSITORY:
        raise ValueError('unexpected controller configuration or repository')
    for key in ['githubTokenFile', 'hcloudTokenFile', 'stateDirectory']:
        value = config[key]
        if not isinstance(value, str) or not value.startswith('/') or '..' in Path(value).parts or '\n' in value:
            raise ValueError('configuration paths must be absolute and normalized')
    if config['location'] not in {'nbg1', 'fsn1', 'hel1'} or type(config['pollSeconds']) is not int or not 60 <= config['pollSeconds'] <= 300:
        raise ValueError('unsupported location or poll interval')
    if not isinstance(config['pools'], dict) or set(config['pools']) != set(POOL_LIMITS):
        raise ValueError('both worker pools are required')
    for name, (server_types, cap, lifetime) in POOL_LIMITS.items():
        pool = config['pools'][name]
        if set(pool) != {'serverType', 'maxWorkers', 'lifetimeSeconds'} or pool['serverType'] not in server_types:
            raise ValueError('unsupported pool configuration')
        if type(pool['maxWorkers']) is not int or not 1 <= pool['maxWorkers'] <= cap or pool['lifetimeSeconds'] != lifetime:
            raise ValueError('worker capacity/lifetime exceeds the reviewed limit')
    return config


def load_config(path):
    return validate_config(json.loads(read_private(path)))
