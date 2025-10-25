#!/usr/bin/env bash
set -euo pipefail

# Configuration with defaults
NAME="${DEVICE_NAME:-JustBoomAmp}"
MODEL="${MODEL_NAME:-JustBoom Amp}"
LOG_LEVEL="${LOG_LEVEL:-3}"
ENABLE_WEBSOCKET_LOG="${ENABLE_WEBSOCKET_LOG:-0}"
CODEC_MPEGH="${CODEC_MPEGH:-true}"
CODEC_MQA="${CODEC_MQA:-false}"
ENABLE_MQA_PASSTHROUGH="${ENABLE_MQA_PASSTHROUGH:-false}"
PLAYBACK_DEVICE="${PLAYBACK_DEVICE:-snd_rpi_justboom_dac}"
CERT_PATH="${TC_CERTIFICATE_PATH:-/app/ifi-tidal-release/id_certificate/IfiAudio_ZenStream.dat}"

# Paths inside the edgecrush3r/ifi container
TC_BIN="/app/ifi-tidal-release/bin/tidal_connect_application"
SPK_BIN="/app/ifi-tidal-release/bin/speaker_controller_application"

echo "=== Tidal Connect Starting ==="
echo "Device: $NAME"
echo "Model: $MODEL"
echo "Playback Device: $PLAYBACK_DEVICE"
echo "Log Level: $LOG_LEVEL"
echo "Certificate Path: $CERT_PATH"

# Test audio device
echo "Testing audio device availability..."
if command -v aplay >/dev/null 2>&1; then
  echo "Available audio devices:"
  aplay -l
  echo ""
  echo "Testing device: $PLAYBACK_DEVICE"
  aplay -L | grep "$PLAYBACK_DEVICE" || echo "Device not found in aplay -L"
else
  echo "aplay not available in container"
fi

# Check if certificate exists
if [[ ! -f "$CERT_PATH" ]]; then
  echo "WARNING: Certificate file not found at $CERT_PATH"
  echo "Using default container certificate"
  CERT_PATH="/app/ifi-tidal-release/id_certificate/IfiAudio_ZenStream.dat"
fi

echo "Starting Speaker Application in Background"
if command -v tmux >/dev/null 2>&1; then
  /usr/bin/tmux new-session -d -s speaker_controller_application "$SPK_BIN" || true
else
  "$SPK_BIN" >/dev/null 2>&1 & disown || true
fi

# Wait a moment for speaker controller to start
sleep 2

echo "Starting TIDAL Connect.."
exec "$TC_BIN" \
  --tc-certificate-path "$CERT_PATH" \
  --playback-device "$PLAYBACK_DEVICE" \
  -f "$NAME" \
  --codec-mpegh "$CODEC_MPEGH" \
  --codec-mqa "$CODEC_MQA" \
  --model-name "$MODEL" \
  --disable-app-security false \
  --disable-web-security false \
  --enable-mqa-passthrough "$ENABLE_MQA_PASSTHROUGH" \
  --log-level "$LOG_LEVEL" \
  --enable-websocket-log "$ENABLE_WEBSOCKET_LOG"