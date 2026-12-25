# terminal/sse_broadcaster.py
import queue
import threading

from core.wire_json import dumps_wire


class MessageAnnouncer:
    def __init__(self):
        self.listeners: list[queue.Queue] = []
        self._lock = threading.Lock()

    def listen(self) -> queue.Queue:
        q = queue.Queue(maxsize=5)
        with self._lock:
            self.listeners.append(q)
        return q

    def unlisten(self, q: queue.Queue) -> None:
        with self._lock:
            try:
                self.listeners.remove(q)
            except ValueError:
                pass

    def announce(self, data: dict) -> None:
        msg = format_sse(dumps_wire(data), event='activeview')
        with self._lock:
            listeners = list(self.listeners)
        for i in reversed(range(len(listeners))):
            try:
                listeners[i].put_nowait(msg)
            except queue.Full:
                # Listener not consuming — treat as dead connection, remove
                self.unlisten(listeners[i])

    def announce_ship_status(self, data: dict) -> None:
        """Broadcast ship status update to all SSE clients on the 'shipstatus' named event."""
        msg = format_sse(dumps_wire(data), event='shipstatus')
        with self._lock:
            listeners = list(self.listeners)
        for i in reversed(range(len(listeners))):
            try:
                listeners[i].put_nowait(msg)
            except queue.Full:
                self.unlisten(listeners[i])

    def announce_generic(self, event: str, data: dict) -> None:
        """Broadcast a named SSE event with arbitrary data to all connected clients."""
        msg = format_sse(dumps_wire(data), event=event)
        with self._lock:
            listeners = list(self.listeners)
        for i in reversed(range(len(listeners))):
            try:
                listeners[i].put_nowait(msg)
            except queue.Full:
                self.unlisten(listeners[i])


def format_sse(data: str, event: str | None = None) -> str:
    msg = f'data: {data}\n\n'
    if event is not None:
        msg = f'event: {event}\n{msg}'
    return msg


# Module-level singleton — one instance per process
broadcaster = MessageAnnouncer()
