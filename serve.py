"""Local server for the game, started by run-game.bat and run-game-phone.bat.

Usage: python serve.py [port] [--phone]
--phone: also answer the other devices in the same network, not only this computer.
"""
import functools
import gzip
import io
import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


PUBLIC = {'.', 'index.html', 'css', 'js', 'assets'}  # Nothing else in this folder is ever sent


class Server(ThreadingHTTPServer):
    # The default is 5: too few for a browser that loads all the scripts and textures at once.
    # The connections in excess are refused, and the game starts with missing files.
    request_queue_size = 128


TEXT = ('.html', '.css', '.js', '.json')


@functools.lru_cache(maxsize=128)
def compress(path, modified):
    with open(path, 'rb') as file:
        return gzip.compress(file.read(), 6)


class Handler(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'  # Many files on the same connection

    def send_head(self):
        path = os.path.relpath(self.translate_path(self.path), self.directory)
        if path.split(os.sep)[0] not in PUBLIC:
            self.send_error(404)
            return None
        file = self.translate_path(self.path)
        if os.path.isdir(file):
            file = os.path.join(file, 'index.html')
        if not file.endswith(TEXT) or not os.path.isfile(file) or 'gzip' not in self.headers.get('Accept-Encoding', ''):
            return super().send_head()

        # Text becomes about 4 times smaller
        modified = os.stat(file).st_mtime_ns
        tag = f'"{modified:x}"'
        if self.headers.get('If-None-Match') == tag:
            self.send_response(304)
            self.send_header('ETag', tag)
            self.end_headers()
            return None
        content = compress(file, modified)
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(file))
        self.send_header('Content-Encoding', 'gzip')
        self.send_header('Vary', 'Accept-Encoding')
        self.send_header('Content-Length', str(len(content)))
        self.send_header('ETag', tag)
        self.end_headers()
        return io.BytesIO(content)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')  # Always check for newer versions of the files
        super().end_headers()


def get_network_address():
    """Address of this computer in the local network. Nothing is actually sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.connect(('10.255.255.255', 1))
        return s.getsockname()[0]


if __name__ == '__main__':
    args = [arg for arg in sys.argv[1:] if arg != '--phone']
    is_phone = '--phone' in sys.argv
    port = int(args[0]) if args else 8421
    folder = os.path.dirname(os.path.abspath(__file__))
    if is_phone:
        print(f'\n  On your phone, open:  http://{get_network_address()}:{port}\n')
        print('  The phone must be on the same Wi-Fi. If Windows asks, allow the access on private networks.')
        print('  Close this window to stop.\n')
    else:
        print(f'Village Horizons: http://127.0.0.1:{port}/index.html  (close this window to stop)')
    Server(('0.0.0.0' if is_phone else '127.0.0.1', port), functools.partial(Handler, directory=folder)).serve_forever()
