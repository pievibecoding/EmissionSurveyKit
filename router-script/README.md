# Router Agent – Boiler Emission Survey Kit

Python 3, standard library only. Runs on GL.iNet GL-X3000 (OpenWrt, aarch64).

## Files

| File | Purpose |
|------|---------|
| `agent.py` | Main poll loop, SIGTERM handler, memory logging |
| `modbus_client.py` | Raw Modbus TCP (FC02/FC04), persistent connection, reconnect |
| `decoder.py` | Decode/scale raw registers; address offset verification |
| `http_sender.py` | HTTPS POST, retry, auth-fail backoff, 60s timeout |
| `buffer.py` | JSON-lines disk buffer, dedup, oldest-first resend |
| `config.py` | Load + validate config.json |
| `simulator.py` | Modbus TCP simulator for laptop testing |
| `config.example.json` | Full config template with real register map |
| `procd.init` | OpenWrt auto-start service |

---

## Laptop Testing

### 0. Setup (once)
```bash
cd router-script
# No pip needed – standard library only
```

### 1. Normal run

Terminal 1 – start simulator:
```bash
python simulator.py --port 5020
```

Terminal 2 – start backend (or use deployed Render URL in config):
```bash
cd ../backend && .venv/Scripts/activate   # Windows
uvicorn app.main:app --port 8000
```

Terminal 3 – configure and run agent:
```bash
cp config.example.json config.json
# Edit config.json:
#   dti.host = "127.0.0.1"
#   dti.port = 5020
#   backend.url = "http://localhost:8000/api/readings"
#   backend.api_key = "dev-insecure-key"
python agent.py --config config.json
```

Expected: readings logged every 4s, all sent OK.

---

### 2. Backend down then up (buffer + ordered resend, no duplicates)

```bash
# Start simulator and agent normally (scenario 1 above)
# Then stop backend (Ctrl-C on uvicorn)
# Watch agent: "Send failed; buffering (buffer=N)"
# Restart backend after ~30s
# Watch agent: "Resending N buffered reading(s)" then "Resent N, buffer now 0"
# Check backend DB has readings in timestamp order with no gaps
```

---

### 3. Backend slow (simulate Render cold start, 30-50s)

```bash
# Start a slow simulator on a different port as a fake backend:
python simulator.py --port 5020 --slow-response 35
# Or: just use the real backend after it has been sleeping (Render free tier)
# Agent uses timeout_s=60 so it waits without crashing
```

---

### 4. Wrong API key

```bash
# In config.json set backend.api_key = "wrong-key"
# Agent logs: "AUTH FAILURE HTTP 401: check API key; backing off 300s"
# Readings are NOT buffered (auth_fail_backoff_s prevents endless accumulation)
```

---

### 5. Simulator stopped then restarted (DTI disconnect)

```bash
# Stop simulator (Ctrl-C)
# Agent logs: "Modbus socket error; reconnecting" with backoff
# Restart simulator
# Agent reconnects automatically within reconnect_backoff_s
```

---

### 6. Network cut (simulate with firewall rule or adapter disable)

```bash
# Disable network adapter or add firewall rule blocking port 5020 and 8000
# Agent buffers readings
# Re-enable network
# Agent reconnects to both Modbus and HTTP
```

---

### 7. Long run – memory and buffer size

```bash
python agent.py --config config.json
# Watch logs every log_memory_interval_s (default 300s):
# "Memory: X.X MB  Buffer: N readings"
# After 1h: RSS should be < 30MB, buffer should be 0 if backend is up
```

---

### Verify address offset

```bash
# Read manual address 30602 (O2) with offset 0 and compare to DTI screen:
python agent.py --config config.json --verify-addr 30602 --offset 0
# Output: FC04  manual=30602  offset=0  protocol=1601  raw=520  signed=520
# If the DTI Modbus Diagnostics screen shows a different value, adjust offset.

# FC02 discrete (ega_online):
python agent.py --config config.json --verify-addr 11809 --fc 2
```

---

## Deploy to Router

### 1. Install Python on router
```bash
# SSH into router
ssh root@192.168.8.1
opkg update
opkg install python3-light
# Verify: python3 --version
```

### 2. Copy files
```bash
# From laptop:
ssh root@192.168.8.1 "mkdir -p /root/emission-agent"
scp agent.py modbus_client.py decoder.py http_sender.py buffer.py config.py \
    config.example.json root@192.168.8.1:/root/emission-agent/

# Create config on router:
ssh root@192.168.8.1
cp /root/emission-agent/config.example.json /root/emission-agent/config.json
vi /root/emission-agent/config.json
# Set: kit_id, backend URL, api_key, dti.host (actual DTI IP), dti.port=502
```

### 3. Install procd service
```bash
scp procd.init root@192.168.8.1:/etc/init.d/emission-agent
ssh root@192.168.8.1
chmod +x /etc/init.d/emission-agent
service emission-agent enable
service emission-agent start
```

### 4. Check logs
```bash
logread -f | grep -i emission
# Or on router directly:
ssh root@192.168.8.1 "logread -f"
```

### 5. Update agent
```bash
scp agent.py decoder.py ... root@192.168.8.1:/root/emission-agent/
ssh root@192.168.8.1 "service emission-agent restart"
```

---

## Scope limits

- Read-only: FC02 and FC04 only. No write function codes ever sent.
- No port forwarding, no VPN required.
- Modbus stays in LAN; only HTTPS goes to Internet.
