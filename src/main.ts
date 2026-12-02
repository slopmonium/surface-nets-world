// Entry point: styles, a WebGL check, then the app.
import './styles.css';

function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

if (webglAvailable()) void import('./app');
else document.getElementById('stage')!.innerHTML = '<div class="err">This page needs WebGL, which this browser has turned off or does not support.</div>';
