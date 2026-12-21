"""
simulator.py – Modbus TCP simulator for the Autoflame Mk8 DTI.

Serves realistic oscillating EGA values on the same address map as the agent
uses (with offset support). Single-threaded, one client at a time.

Usage:
  python simulator.py [--host 127.0.0.1] [--port 502] [--offset 0]
                      [--dropout-rate 0.05] [--ega-offline-after 0]
                      [--slow-response 0]

  --dropout-rate     probability (0.0-1.0) a register read returns an exception
  --ega-offline-after  force ega_online=0 after this many readings (0=never)
  --slow-response    add this many seconds delay to every response (simulate cold start)
"""
import argparse
import logging
import math
import random
import socket
import struct
import sys
import threading
import time

logging.basicConfig(
    stream=sys.stdout,
    level=logging.INFO,
    format="%(asctime)s %(levelname)s simulator: %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
log = logging.getLogger("simulator")

# ------------------------------------------------------------------ #
# Synthetic EGA values – oscillate around realistic baselines          #
# ------------------------------------------------------------------ #

def _osc(base: float, amp: float, period_s: float, t: float,
         noise: float = 0.0) -> float:
    return base + amp * math.sin(2 * math.pi * t / period_s) + random.uniform(-noise, noise)


def build_registers(t: float, temp_flag: int = 0) -> dict[int, int]:
    """
    Return dict {manual_addr: raw_unsigned_16bit_value}.
    temp_flag: 0 = °C, 1 = °F (simulator always stores °C scaled values,
               but sets the flag register accordingly).
    """
    o2       = max(0.5, _osc(5.0, 1.5, 120, t, 0.1))    # %
    co2      = max(0.1, _osc(10.5, 1.0, 110, t, 0.05))
    co       = max(0,   _osc(80,   40,  90,  t, 5))
    no       = max(0,   _osc(30,   10,  80,  t, 2))
    nox      = co + no * 0.6 + random.uniform(-2, 2)
    flue_c   = _osc(210, 20, 150, t, 2)
    eff      = max(60.0, _osc(88, 3, 130, t, 0.5))
    amb_c    = _osc(28, 2, 300, t, 0.5)
    fuel_int = max(0, int(_osc(45, 10, 100, t, 1)))
    fuel_dec = max(0, min(9, int(_osc(5, 4, 70, t, 0))))

    # Raw 16-bit encoding
    def u16(v: float) -> int:
        return int(round(v)) & 0xFFFF

    def s16(v: float) -> int:
        iv = int(round(v))
        if iv < 0:
            iv = iv & 0xFFFF
        return iv & 0xFFFF

    return {
        # Block 1: 30601-30609
        30601: 0,                           # reserved / not used by agent
        30602: u16(o2 * 100),               # O2 ×0.01 %
        30603: u16(co2 * 100),              # CO2 ×0.01 %
        30604: u16(co),                     # CO ppm
        30605: u16(no),                     # NO ppm
        30606: 0,
        30607: s16(flue_c * 10),            # flue temp ×0.1 signed
        30608: u16(eff * 10),               # efficiency ×0.1
        30609: 0,                           # ega_error (0 = no fault)
        # 30610 undocumented – not served
        # Block 2: 30611-30618
        30611: 0,
        30612: s16(amb_c),                  # ambient temp signed integer
        30613: 0,
        30614: u16(nox),                    # NOx ppm
        30615: 0,
        30616: 0,
        30617: u16(fuel_int),               # fuel flow integer part
        30618: u16(fuel_dec),               # fuel flow decimal ×10
        # Analog I/O (optional)
        31561: u16(fuel_int * 50),          # raw 0-65535 analog input
    }


# ------------------------------------------------------------------ #
# Modbus TCP frame handling                                            #
# ------------------------------------------------------------------ #

class ModbusSimulator:
    def __init__(self, host: str, port: int, offset: int,
                 dropout_rate: float, ega_offline_after: int,
                 slow_s: float):
        self.host             = host
        self.port             = port
        self.offset           = offset
        self.dropout_rate     = dropout_rate
        self.ega_offline_after = ega_offline_after
        self.slow_s           = slow_s
        self._reading_count   = 0

    def serve_forever(self) -> None:
        srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        srv.bind((self.host, self.port))
        srv.listen(5)
        srv.settimeout(1.0)   # allow accept() to unblock for Ctrl+C check
        log.info("Simulator listening on %s:%d  offset=%d  dropout=%.2f",
                 self.host, self.port, self.offset, self.dropout_rate)
        log.info("Press Ctrl+C to stop")
        try:
            while True:
                try:
                    conn, addr = srv.accept()
                    log.info("Client connected from %s", addr)
                    t = threading.Thread(target=self._handle, args=(conn,), daemon=True)
                    t.start()
                except socket.timeout:
                    continue   # loop back to check for KeyboardInterrupt
                except Exception as exc:
                    log.error("Accept error: %s", exc)
        except KeyboardInterrupt:
            log.info("Simulator stopped (Ctrl+C)")
        finally:
            srv.close()

    def _handle(self, conn: socket.socket) -> None:
        try:
            while True:
                data = self._recv_frame(conn)
                if data is None:
                    break
                if self.slow_s > 0:
                    time.sleep(self.slow_s)
                resp = self._process(data)
                if resp:
                    conn.sendall(resp)
        except Exception as exc:
            log.debug("Client handler error: %s", exc)
        finally:
            conn.close()
            log.info("Client disconnected")

    @staticmethod
    def _recv_frame(conn: socket.socket):
        try:
            header = b""
            while len(header) < 6:
                chunk = conn.recv(6 - len(header))
                if not chunk:
                    return None
                header += chunk
            tid, proto, length = struct.unpack(">HHH", header)
            body = b""
            while len(body) < length:
                chunk = conn.recv(length - len(body))
                if not chunk:
                    return None
                body += chunk
            return header + body
        except OSError:
            return None

    def _process(self, frame: bytes):
        tid   = struct.unpack(">H", frame[0:2])[0]
        unit  = frame[6]
        fc    = frame[7]

        if fc == 0x04:
            return self._fc04(frame, tid, unit)
        elif fc == 0x02:
            return self._fc02(frame, tid, unit)
        else:
            # Return exception: illegal function
            pdu = bytes([fc | 0x80, 0x01])
            return self._mbap(tid, unit, pdu)

    def _fc04(self, frame: bytes, tid: int, unit: int):
        start_proto, count = struct.unpack(">HH", frame[8:12])
        start_manual = start_proto + 30001 - self.offset
        t = time.monotonic()
        regs = build_registers(t)

        if random.random() < self.dropout_rate:
            log.debug("Simulating dropout for FC04 start=%d", start_manual)
            pdu = bytes([0x84, 0x04])   # exception: server device failure
            return self._mbap(tid, unit, pdu)

        words = []
        for i in range(count):
            addr = start_manual + i
            words.append(regs.get(addr, 0))

        byte_count = count * 2
        pdu = struct.pack(f">BBB{count}H", 0x04, 0, byte_count, *words)[1:]
        # Repack properly
        pdu = bytes([0x04, byte_count]) + struct.pack(f">{count}H", *words)
        self._reading_count += 1
        return self._mbap(tid, unit, pdu)

    def _fc02(self, frame: bytes, tid: int, unit: int):
        start_proto, count = struct.unpack(">HH", frame[8:12])
        start_manual = start_proto + 10001 - self.offset
        t = time.monotonic()

        # Simulate ega_online discrete (11809) and temp unit flag (11004)
        ega_online = 1
        if self.ega_offline_after > 0 and self._reading_count >= self.ega_offline_after:
            ega_online = 0

        discrete_map = {
            11004: 0,          # temp unit flag: 0 = °C
            11809: ega_online,
        }

        bits = []
        for i in range(count):
            bits.append(discrete_map.get(start_manual + i, 0))

        # Pack bits into bytes
        byte_count = (count + 7) // 8
        packed = bytearray(byte_count)
        for i, b in enumerate(bits):
            if b:
                packed[i // 8] |= (1 << (i % 8))

        pdu = bytes([0x02, byte_count]) + bytes(packed)
        return self._mbap(tid, unit, pdu)

    @staticmethod
    def _mbap(tid: int, unit: int, pdu: bytes) -> bytes:
        length = len(pdu) + 1
        return struct.pack(">HHHB", tid, 0, length, unit) + pdu


# ------------------------------------------------------------------ #
# Entry point                                                          #
# ------------------------------------------------------------------ #

def main():
    p = argparse.ArgumentParser(description="Modbus TCP Simulator for DTI80100")
    p.add_argument("--host",               default="127.0.0.1")
    p.add_argument("--port",               type=int,   default=5020,
                   help="Port to listen on (use 5020 to avoid needing root; configure agent accordingly)")
    p.add_argument("--offset",             type=int,   default=0)
    p.add_argument("--dropout-rate",       type=float, default=0.0,
                   help="Probability (0.0-1.0) a register read returns an error response")
    p.add_argument("--ega-offline-after",  type=int,   default=0,
                   help="Force ega_online=0 after N readings (0 = never)")
    p.add_argument("--slow-response",      type=float, default=0.0,
                   help="Add N seconds delay to every response")
    args = p.parse_args()

    sim = ModbusSimulator(
        host              = args.host,
        port              = args.port,
        offset            = args.offset,
        dropout_rate      = args.dropout_rate,
        ega_offline_after = args.ega_offline_after,
        slow_s            = args.slow_response,
    )
    sim.serve_forever()


if __name__ == "__main__":
    main()
