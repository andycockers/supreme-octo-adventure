import express from 'express';
import cors from 'cors';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const app = express();
const port = 3000;

// Use card 3 for JustBoom Amp Hat
const ALSA_CARD = process.env.ALSA_CARD || '3';
const ALSA_DEVICE = process.env.ALSA_DEVICE || '0';

app.use(cors());
app.use(express.json());

// Add startup delay to ensure everything is ready
let serverReady = false;

// Discover available audio controls
async function discoverAudioControls() {
  try {
    console.log('Discovering available audio controls...');
    
    // Get all available controls
    const { stdout: controlsStdout } = await execAsync(`amixer -c ${ALSA_CARD} scontrols`);
    console.log('Available controls:', controlsStdout);
    
    // Get current values for key controls
    const keyControls = ['Analogue', 'Digital', 'EQ'];
    for (const control of keyControls) {
      try {
        const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "${control}"`);
        console.log(`Control "${control}":`, stdout.substring(0, 300).replace(/\n/g, ' '));
      } catch (error) {
        console.log(`Error reading control "${control}":`, error.message);
      }
    }
    
    return keyControls;
  } catch (error) {
    console.error('Error discovering controls:', error);
    return [];
  }
}

// Test audio setup on startup
async function testAudioSetup() {
  try {
    console.log('Testing audio setup for JustBoom Amp Hat...');
    console.log(`Using ALSA card: ${ALSA_CARD}, device: ${ALSA_DEVICE}`);
    
    await discoverAudioControls();
    
    // Mark server as ready
    serverReady = true;
    console.log('Audio control server is ready!');
    
  } catch (error) {
    console.error('Audio setup test failed:', error);
    // Still mark as ready to accept requests
    serverReady = true;
  }
}

// Middleware to check if server is ready
app.use((req, res, next) => {
  if (!serverReady && req.path !== '/health' && req.path !== '/api/test' && req.path !== '/api/ready') {
    return res.status(503).json({ 
      error: 'Service starting up', 
      message: 'Audio control server is initializing, please try again in a moment' 
    });
  }
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  if (serverReady) {
    res.json({ status: 'ready', timestamp: new Date().toISOString() });
  } else {
    res.status(503).json({ status: 'starting', timestamp: new Date().toISOString() });
  }
});

// Ready check endpoint
app.get('/api/ready', (req, res) => {
  res.json({ 
    status: 'ready', 
    message: 'Audio control server is ready',
    timestamp: new Date().toISOString()
  });
});

// Audio control endpoint - generic command execution
app.post('/api/audio', async (req, res) => {
  try {
    const { command } = req.body;
    
    if (!command) {
      return res.status(400).json({ success: false, error: 'No command provided' });
    }

    console.log('Executing command:', command);
    const { stdout, stderr } = await execAsync(command);
    
    res.json({ 
      success: true, 
      output: stdout,
      error: stderr 
    });
  } catch (error) {
    console.error('Command error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Volume control using Digital control (which has proper range 0-207)
app.post('/api/volume/:level', async (req, res) => {
  try {
    const level = parseInt(req.params.level);
    if (level < 0 || level > 100) {
      return res.status(400).json({ error: 'Volume must be between 0 and 100' });
    }
    
    // Convert 0-100% to 0-207 for Digital control
    const digitalLevel = Math.round((level / 100) * 207);
    const command = `amixer -c ${ALSA_CARD} sset "Digital" ${digitalLevel}`;
    const { stdout } = await execAsync(command);
    
    res.json({ 
      success: true, 
      control: 'Digital',
      level: `${level}%`,
      digital_level: digitalLevel,
      output: stdout 
    });
    
  } catch (error) {
    console.error('Volume control error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Bass control - using EQ control
app.post('/api/bass/:level', async (req, res) => {
  try {
    const level = parseInt(req.params.level);
    if (level < -20 || level > 20) {
      return res.status(400).json({ error: 'Bass must be between -20 and 20' });
    }
    
    // Convert -20 to +20 range to 0-255 for EQ control
    const eqLevel = Math.round(((level + 20) / 40) * 255);
    const command = `amixer -c ${ALSA_CARD} sset "EQ" ${eqLevel}`;
    const { stdout } = await execAsync(command);
    
    res.json({ 
      success: true, 
      control: 'EQ',
      level: `${level}dB`,
      eq_level: eqLevel,
      output: stdout 
    });
    
  } catch (error) {
    console.error('Bass control error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Treble control using EQ control
app.post('/api/treble/:level', async (req, res) => {
  try {
    const level = parseInt(req.params.level);
    if (level < -20 || level > 20) {
      return res.status(400).json({ error: 'Treble must be between -20 and 20' });
    }
    
    // Convert -20 to +20 range to 0-255 for EQ control
    const eqLevel = Math.round(((level + 20) / 40) * 255);
    const command = `amixer -c ${ALSA_CARD} sset "EQ" ${eqLevel}`;
    const { stdout } = await execAsync(command);
    
    res.json({ 
      success: true, 
      control: 'EQ',
      level: `${level}dB`,
      eq_level: eqLevel,
      output: stdout 
    });
    
  } catch (error) {
    console.error('Treble control error:', error);
    res.status(500).json({ 
      success: false, 
      error: error.message 
    });
  }
});

// Status endpoint
app.get('/api/status', async (req, res) => {
  try {
    // Check if Tidal Connect is running
    let tidalStatus = 'unknown';
    let audioStatus = 'unknown';
    
    try {
      const { stdout } = await execAsync('pgrep tidal_connect_application');
      tidalStatus = stdout.trim().length > 0 ? 'running' : 'stopped';
    } catch (error) {
      tidalStatus = 'stopped';
    }
    
    // Check audio device status
    try {
      await execAsync(`amixer -c ${ALSA_CARD} scontrols`);
      audioStatus = 'working';
    } catch (error) {
      audioStatus = 'error';
    }
    
    res.json({ 
      tidal_connect: tidalStatus,
      audio: audioStatus,
      alsa_card: ALSA_CARD,
      alsa_device: ALSA_DEVICE,
      device_name: 'JustBoom Amp',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ 
      error: 'Status check failed',
      message: error.message 
    });
  }
});

// Get current audio levels - FIXED volume reading
app.get('/api/audio/levels', async (req, res) => {
  try {
    // Get current volume from Digital control (convert 0-207 to 0-100%)
    const getVolume = async () => {
      try {
        const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "Digital"`);
        console.log('Digital control output:', stdout);
        
        // Try multiple patterns to extract the volume level
        let digitalLevel = 207; // default to max
        
        // Pattern 1: Look for "Playback 207 [100%]"
        const playbackMatch = stdout.match(/Playback (\d+) \[/);
        if (playbackMatch) {
          digitalLevel = parseInt(playbackMatch[1]);
        } 
        // Pattern 2: Look for "Mono: Playback 207"
        else {
          const monoMatch = stdout.match(/Mono:.*Playback (\d+)/);
          if (monoMatch) {
            digitalLevel = parseInt(monoMatch[1]);
          }
        }
        
        const percent = Math.round((digitalLevel / 207) * 100);
        console.log(`Digital level: ${digitalLevel}, Percent: ${percent}%`);
        return `${percent}%`;
      } catch (error) {
        console.error('Error reading volume:', error);
        return '50%';
      }
    };

    // Get current levels from EQ control (for treble display)
    const getEQ = async () => {
      try {
        const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "EQ"`);
        const match = stdout.match(/Front Left: (\d+) /);
        if (match) {
          const eqLevel = parseInt(match[1]);
          // Convert 0-255 range to -20 to +20 for display
          const displayLevel = Math.round(((eqLevel / 255) * 40) - 20);
          return `${displayLevel}dB`;
        }
        return '0dB';
      } catch (error) {
        return '0dB';
      }
    };

    // Get bass level (for now, we don't have a separate bass control)
    const getBass = async () => {
      // Since we're using EQ for both bass and treble, return the same value
      try {
        const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "EQ"`);
        const match = stdout.match(/Front Left: (\d+) /);
        if (match) {
          const eqLevel = parseInt(match[1]);
          const displayLevel = Math.round(((eqLevel / 255) * 40) - 20);
          return `${displayLevel}dB`;
        }
        return '0dB';
      } catch (error) {
        return '0dB';
      }
    };

    const [volume, bass, treble] = await Promise.all([
      getVolume(),
      getBass(),
      getEQ()
    ]);

    res.json({
      volume,
      bass, 
      treble,
      card: ALSA_CARD,
      device: ALSA_DEVICE,
      controls: {
        volume: 'Digital',
        bass: 'EQ (shared)', 
        treble: 'EQ (shared)'
      }
    });
  } catch (error) {
    console.error('Error in audio/levels:', error);
    res.status(500).json({ 
      error: 'Failed to get audio levels',
      volume: '70%',
      bass: '0dB',
      treble: '0dB'
    });
  }
});

// Debug endpoint to see raw Digital control output
app.get('/api/debug/digital', async (req, res) => {
  try {
    const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "Digital"`);
    res.json({
      raw_output: stdout,
      lines: stdout.split('\n')
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get detailed control information
app.get('/api/audio/controls', async (req, res) => {
  try {
    const { stdout } = await execAsync(`amixer -c ${ALSA_CARD} scontrols`);
    const controls = stdout.split('\n')
      .filter(line => line.includes("Simple mixer control"))
      .map(line => {
        const match = line.match(/'([^']+)'/);
        return match ? match[1] : null;
      })
      .filter(Boolean);
    
    // Get details for each control
    const controlDetails = {};
    for (const control of controls) {
      try {
        const { stdout: detailStdout } = await execAsync(`amixer -c ${ALSA_CARD} sget "${control}"`);
        controlDetails[control] = detailStdout.substring(0, 500);
      } catch (error) {
        controlDetails[control] = `Error: ${error.message}`;
      }
    }
    
    res.json({
      controls,
      details: controlDetails
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get control information' });
  }
});

// Test all audio controls
app.get('/api/audio/test', async (req, res) => {
  try {
    const tests = [
      { command: `amixer -c ${ALSA_CARD} sset "Digital" 145`, description: 'Set volume to 70%' },
      { command: `amixer -c ${ALSA_CARD} sset "EQ" 128`, description: 'Set EQ to neutral (0dB)' },
    ];

    const results = [];
    for (const test of tests) {
      try {
        const { stdout } = await execAsync(test.command);
        results.push({
          test: test.description,
          success: true,
          output: stdout.substring(0, 200)
        });
      } catch (error) {
        results.push({
          test: test.description,
          success: false,
          error: error.message
        });
      }
    }

    res.json({ tests: results });
  } catch (error) {
    res.status(500).json({ error: 'Audio test failed' });
  }
});

app.get('/api/test', (req, res) => {
  res.json({ 
    message: 'Audio control server is running!',
    alsa_card: ALSA_CARD,
    alsa_device: ALSA_DEVICE,
    version: '1.0.0',
    ready: serverReady
  });
});

// START THE SERVER
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Audio control server running on port ${port}`);
  console.log(`Using ALSA card ${ALSA_CARD}, device ${ALSA_DEVICE}`);
  console.log(`Server accessible at: http://0.0.0.0:${port}`);
  
  // Mark server as ready immediately since we're listening
  serverReady = true;
  console.log('Audio control server is ready!');
  
  // Initialize audio setup after server starts
  setTimeout(() => {
    testAudioSetup();
  }, 2000);
});

// Handle graceful shutdown
process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});