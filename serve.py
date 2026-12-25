"""Local server for the game, started by run-game.bat. Usage: python serve.py [port]"""
import functools
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class Server(ThreadingHTTPServer):
    # The default is 5: too few for a browser that loads all the scripts and textures at once.
    # The connections in excess are refused, and the game starts with missing files.
    request_queue_size = 128


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')  # Always check for newer versions of the files
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8421
    folder = os.path.dirname(os.path.abspath(__file__))
    print(f'Village Horizons: http://127.0.0.1:{port}/index.html  (close this window to stop)')
    Server(('127.0.0.1', port), functools.partial(Handler, directory=folder)).serve_forever()
