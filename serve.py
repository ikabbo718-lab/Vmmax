"""Run the site on your computer: python serve.py"""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

handler = partial(SimpleHTTPRequestHandler, directory=Path(__file__).parent)
print("Open http://localhost:8000")
ThreadingHTTPServer(("127.0.0.1", 8000), handler).serve_forever()
