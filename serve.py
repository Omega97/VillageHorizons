"""Local server for the game, started by run-game.bat and run-game-phone.bat.

Usage: python serve.py [port] [--phone]
--phone: also answer the other devices in the same network, not only this computer.
"""
import functools
import os
import socket
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


PUBLIC = {'.', 'index.html', 'css', 'js', 'assets'}  # Nothing else in this folder is ever sent


class Server(ThreadingHTTPServer):
    # The default is 5: too few for a browser that loads all the scripts and textures at once.
    # The connections in excess are refused, and the game starts with missing files.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = os.path.relpath(self.translate_path(self.path), self.directory)
        if path.split(os.sep)[0] not in PUBLIC:
            self.send_error(404)
            return None
        return super().send_head()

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
