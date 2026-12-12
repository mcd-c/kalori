import { mount } from 'svelte'
import './app.css'
import App from './App.svelte'

// Nothing in the app needs zooming. iOS ignores user-scalable=no, so block Safari's pinch gesture too.
for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(type, (e) => e.preventDefault(), { passive: false })
}

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
