import functools, http.server, sys, threading
class Q(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.webmanifest':'application/manifest+json', '.js':'text/javascript'}
    def log_message(self,*a): pass
def serve(root, port=0):
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), functools.partial(Q, directory=str(root)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s
