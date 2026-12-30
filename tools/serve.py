import http.server
import socketserver

PORT = 8000
HOST = "0.0.0.0"


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()


class ThreadedTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    with ThreadedTCPServer((HOST, PORT), NoCacheHandler) as httpd:
        print(f"KazeDrift no-cache server running at http://{HOST}:{PORT}", flush=True)
        httpd.serve_forever()
