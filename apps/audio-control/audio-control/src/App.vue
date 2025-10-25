<template>
  <div class="control-panel">
    <h1>Audio Control Panel</h1>
    
    <div :class="['status', isConnected ? 'connected' : 'disconnected']">
      {{ statusMessage }}
    </div>

    <div class="control-group">
      <label for="volume">Volume: {{ volume }}%</label>
      <input 
        type="range" 
        id="volume" 
        v-model.number="volume" 
        min="0" 
        max="100" 
        @change="updateVolume"
      >
      <div class="value-display">{{ volume }}%</div>
    </div>

    <div class="control-group">
      <label for="bass">Bass: {{ bass }}dB</label>
      <input 
        type="range" 
        id="bass" 
        v-model.number="bass" 
        min="-20" 
        max="20" 
        @change="updateBass"
      >
      <div class="value-display">{{ bass }}dB</div>
    </div>

    <div class="control-group">
      <label for="treble">Treble: {{ treble }}dB</label>
      <input 
        type="range" 
        id="treble" 
        v-model.number="treble" 
        min="-20" 
        max="20" 
        @change="updateTreble"
      >
      <div class="value-display">{{ treble }}dB</div>
    </div>

    <button @click="refreshStatus" :disabled="loading">
      {{ loading ? 'Refreshing...' : 'Refresh Status' }}
    </button>
  </div>
</template>

<script>
import { ref, onMounted } from 'vue'

export default {
  name: 'App',
  setup() {
    const volume = ref(50)
    const bass = ref(0)
    const treble = ref(0)
    const isConnected = ref(false)
    const loading = ref(false)
    const statusMessage = ref('Checking connection...')

    const executeCommand = async (command) => {
      try {
        const response = await fetch('/api/audio', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ command })
        })
        return await response.json()
      } catch (error) {
        console.error('Error executing command:', error)
        return { success: false, error: error.message }
      }
    }

    const updateVolume = async () => {
      const result = await executeCommand(`amixer -c 0 sset PCM ${volume.value}%`)
      if (!result.success) {
        console.error('Failed to update volume:', result.error)
      }
    }

    const updateBass = async () => {
      const result = await executeCommand(`amixer -c 0 sset Bass ${bass.value}dB`)
      if (!result.success) {
        console.error('Failed to update bass:', result.error)
      }
    }

    const updateTreble = async () => {
      const result = await executeCommand(`amixer -c 0 sset Treble ${treble.value}dB`)
      if (!result.success) {
        console.error('Failed to update treble:', result.error)
      }
    }

    const checkConnection = async () => {
      try {
        const response = await fetch('/api/status')
        const data = await response.json()
        isConnected.value = data.connected
        statusMessage.value = data.connected ? 'Connected to Tidal Connect' : 'Not connected to Tidal Connect'
      } catch (error) {
        statusMessage.value = 'Error checking connection'
        isConnected.value = false
      }
    }

    const refreshStatus = async () => {
      loading.value = true
      await checkConnection()
      loading.value = false
    }

    onMounted(() => {
      checkConnection()
      // Refresh status every 30 seconds
      setInterval(checkConnection, 30000)
    })

    return {
      volume,
      bass,
      treble,
      isConnected,
      loading,
      statusMessage,
      updateVolume,
      updateBass,
      updateTreble,
      refreshStatus
    }
  }
}
</script>