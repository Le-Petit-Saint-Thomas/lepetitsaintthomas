"""Bounded REST transport. No redirecting credentials or retrying mutations."""
import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import build_opener, HTTPRedirectHandler, Request


class ApiError(RuntimeError):
    def __init__(self, message, status=None):
        super().__init__(message)
        self.status = status


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Api:
    def __init__(self, base, token):
        self.base = base.rstrip('/')
        self.token = token
        self.opener = build_opener(NoRedirect())

    def request(self, method, path, body=None):
        if not path.startswith('/') or path.startswith('//'):
            raise ValueError('API paths must remain on the configured origin')
        headers = {'Authorization': 'Bearer ' + self.token, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2026-03-10', 'User-Agent': 'lpst-runner-controller'}
        if body is not None:
            headers['Content-Type'] = 'application/json'
        request = Request(self.base + path, data=json.dumps(body).encode() if body is not None else None, headers=headers, method=method)
        try:
            with self.opener.open(request, timeout=20) as response:
                payload = response.read(4 * 1024 * 1024 + 1)
                if len(payload) > 4 * 1024 * 1024:
                    raise ApiError('API response exceeds bounded size')
                return json.loads(payload) if payload else {}
        except HTTPError as error:
            # Provider bodies can contain user data or credentials. Never print them.
            raise ApiError(f'{method} API request returned HTTP {error.code}', error.code) from None
        except (URLError, TimeoutError, OSError, ValueError):
            raise ApiError(f'{method} API request failed or returned invalid JSON') from None

    def pages(self, path, key):
        rows, page = [], 1
        page_size = 50 if self.base == 'https://api.hetzner.cloud/v1' else 100
        for _ in range(100):
            separator = '&' if '?' in path else '?'
            result = self.request('GET', path + separator + urlencode({'per_page': page_size, 'page': page}))
            if not isinstance(result, dict) or not isinstance(result.get(key), list):
                raise ApiError('invalid inventory response')
            chunk = result[key]
            rows.extend(chunk)
            if 'meta' in result:
                next_page = result['meta']['pagination']['next_page']
                if next_page is None:
                    return rows
                if type(next_page) is not int or next_page <= page:
                    raise ApiError('invalid inventory pagination')
                page = next_page
            elif len(chunk) < page_size:
                return rows
            else:
                page += 1
        raise ApiError('inventory pagination exceeded safety bound')
