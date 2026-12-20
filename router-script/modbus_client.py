"""
modbus_client.py – Raw Modbus TCP over sockets, read-only.

Supports:
  FC02 – Read Discrete Inputs   (1-bit)
  FC04 – Read Input Registers   (16-bit)

Connection is kept persistent; on any error it closes and
reconnects with exponential backoff (capped at max_backoff_s).

NEVER issues any write function code.
"""
import logging
import socket
import struct
import time
from typing import Optional

log = logging.getLogger(__name__)

# Modbus TCP ADU: Transaction ID (2) + Protocol (2) + Length (2) + Unit ID (1) = 7 bytes header
_MBAP_FMT = ">HHHB"  # tid, protocol=0, length, unit_id
_REQ_FMT  = ">BB HH"  # (inside PDU) func_code, (padding), start_addr, quantity


class ModbusError(Exception):
    pass


class ModbusClient:
    def __init__(self, host: str, port: int, unit_id: int,
                 connect_timeout: float, recv_timeout: float,
                 reconnect_backoff: float, max_backoff: float = 60.0):
        self.host = host
        self.port = port
        self.unit_id = unit_id
        self.connect_timeout = connect_timeout
        self.recv_timeout = recv_timeout
        self.reconnect_backoff = reconnect_backoff
        self.max_backoff = max_backoff

        self._sock: Optional[socket.socket] = None
        self._tid: int = 0
        self._backoff: float = reconnect_backoff

    # ------------------------------------------------------------------ #
    # Public API                                                           #
    # ------------------------------------------------------------------ #

    def read_input_registers(self, start: int, count: int) -> list[int]:
        """FC04 – Read Input Registers. Returns list of unsigned 16-bit ints."""
        return self._request(0x04, start, count)

    def read_discrete_inputs(self, start: int, count: int) -> list[int]:
        """FC02 – Read Discrete Inputs. Returns list of 0/1 values."""
        raw = self._request(0x02, start, count)
        # FC02 response packs bits into bytes; unpack them
        bits = []
        for byte in raw:
            for b in range(8):
                bits.append((byte >> b) & 1)
                if len(bits) == count:
                    return bits
        return bits[:count]

    def close(self) -> None:
        if self._sock:
            try:
                self._sock.close()
            except OSError:
                pass
            self._sock = None

    # ------------------------------------------------------------------ #
    # Internal                                                             #
    # ------------------------------------------------------------------ #

    def _connect(self) -> None:
        self.close()
        backoff = self._backoff
        while True:
            try:
                s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
                s.settimeout(self.connect_timeout)
                s.connect((self.host, self.port))
                s.settimeout(self.recv_timeout)
                self._sock = s
                self._backoff = self.reconnect_backoff   # reset on success
                log.info("Modbus connected to %s:%d", self.host, self.port)
                return
            except OSError as exc:
                log.warning("Modbus connect failed (%s); retry in %.1fs", exc, backoff)
                time.sleep(backoff)
                backoff = min(backoff * 2, self.max_backoff)

    def _request(self, func_code: int, start: int, count: int) -> list[int]:
        if self._sock is None:
            self._connect()

        self._tid = (self._tid + 1) & 0xFFFF
        pdu = struct.pack(">BHH", func_code, start, count)
        mbap = struct.pack(_MBAP_FMT, self._tid, 0, len(pdu) + 1, self.unit_id)
        frame = mbap + pdu

        try:
            self._sock.sendall(frame)
            resp = self._recv_frame()
        except OSError as exc:
            log.warning("Modbus socket error: %s; reconnecting", exc)
            self.close()
            raise ModbusError(f"socket error: {exc}") from exc

        return self._parse_response(func_code, resp)

    def _recv_frame(self) -> bytes:
        # Read MBAP header (6 bytes) to learn PDU length
        header = self._recv_exactly(6)
        _tid, _proto, length = struct.unpack(">HHH", header)
        payload = self._recv_exactly(length)
        return header + payload

    def _recv_exactly(self, n: int) -> bytes:
        buf = b""
        while len(buf) < n:
            chunk = self._sock.recv(n - len(buf))
            if not chunk:
                raise ModbusError("connection closed by remote")
            buf += chunk
        return buf

    @staticmethod
    def _parse_response(func_code: int, frame: bytes) -> list[int]:
        # Byte 7 (index 6) = unit_id; byte 8 = function code or error
        resp_func = frame[7]
        if resp_func & 0x80:
            exc_code = frame[8]
            raise ModbusError(f"exception code 0x{exc_code:02X}")
        if resp_func != func_code:
            raise ModbusError(f"unexpected function code 0x{resp_func:02X}")

        byte_count = frame[8]
        data = frame[9: 9 + byte_count]

        if func_code == 0x04:  # Input Registers → 16-bit words
            count = byte_count // 2
            return list(struct.unpack(f">{count}H", data))
        else:  # FC02 Discrete Inputs → raw bytes, caller unpacks bits
            return list(data)
