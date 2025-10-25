#!/bin/bash

echo "Setting up Tidal Connect with Audio Control..."

# Create directories
mkdir -p tidal-connect tidal-config html audio-control

# Make entrypoint executable
chmod +x tidal-connect/entrypoint.sh

# Create placeholder certificate if needed
if [ ! -f "./tidal-config/IfiAudio_ZenStream.dat" ]; then
    echo "Note: Using container's default certificate file"
    # The container has its own certificate, so we'll use that
fi

# Build and start services
echo "Building and starting Docker containers..."
docker compose up -d --build

echo "Setup complete!"
echo "Wait 30 seconds for services to start, then access:"
echo "Control Panel: http://$(hostname -I | awk '{print $1}')"
echo ""
echo "To check if services are running:"
echo "docker-compose ps"
echo ""
echo "To view logs:"
echo "docker-compose logs tidal-connect -f"