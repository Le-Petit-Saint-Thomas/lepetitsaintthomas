from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import threading
import unittest
from urllib.parse import parse_qs, urlsplit

from test_worker import module


class TransportTests(unittest.TestCase):
    def setUp(self):
        self.api = module(self, 'api')

    def test_real_transport_headers_json_pagination_and_redacted_errors(self):
        recorded = []
        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass
            def do_GET(self):
                recorded.append((self.path, self.headers.get('Authorization')))
                if self.path == '/denied':
                    self.send_response(403)
                    self.end_headers()
                    self.wfile.write(b'private provider diagnostic must not be logged')
                    return
                rows = list(range(100)) if parse_qs(urlsplit(self.path).query)['page'] == ['1'] else [100]
                self.send_response(200)
                self.end_headers()
                self.wfile.write(json.dumps({'jobs': rows}).encode())
        server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        api = self.api.Api(f'http://127.0.0.1:{server.server_port}', 'synthetic-private-token')
        self.assertEqual(len(api.pages('/jobs?filter=all', 'jobs')), 101)
        self.assertEqual(recorded[0][1], 'Bearer synthetic-private-token')
        with self.assertRaises(self.api.ApiError) as failure:
            api.request('GET', '/denied')
        self.assertNotIn('private provider diagnostic', str(failure.exception))
        self.assertNotIn('synthetic-private-token', str(failure.exception))

    def test_cloud_explicit_pagination_and_later_page_failure(self):
        api = self.api.Api('https://api.hetzner.cloud/v1', 'synthetic-token')
        calls = []
        def request(method, path, body=None):
            calls.append(path)
            return {'servers': [{'id': len(calls)}], 'meta': {'pagination': {'next_page': 2 if len(calls) == 1 else None}}}
        api.request = request
        self.assertEqual(len(api.pages('/servers', 'servers')), 2)
        def fail(method, path, body=None):
            if 'page=2' in path:
                raise self.api.ApiError('synthetic second-page failure')
            return {'runners': [{}] * 100}
        api.request = fail
        with self.assertRaises(self.api.ApiError):
            api.pages('/runners', 'runners')


if __name__ == '__main__':
    unittest.main()
