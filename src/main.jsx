import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

import { Capacitor } from '@capacitor/core'
import { SplashScreen } from '@capacitor/splash-screen'
import { StatusBar, Style } from '@capacitor/status-bar'
import { App as CapApp } from '@capacitor/app'

window.onerror = (msg, src, line, col, err) => {
  const div = document.createElement('div')
  div.style.cssText = `
    padding:20px;font-family:monospace;
    font-size:13px;color:#DC2626;
    background:white;min-height:100vh;
    white-space:pre-wrap;word-break:break-all;
  `
  div.innerHTML = `
    <h2 style="margin-bottom:12px">App Error</h2>
    <b>Message:</b> ${msg}\n
    <b>Line:</b> ${line}:${col}\n
    <b>Stack:</b>\n${err?.stack || 'none'}
  `
  document.body.innerHTML = ''
  document.body.appendChild(div)
}

window.addEventListener('unhandledrejection', e => {
  const div = document.createElement('div')
  div.style.cssText = `
    padding:20px;font-family:monospace;
    font-size:13px;color:#DC2626;
    background:white;min-height:100vh;
    white-space:pre-wrap;word-break:break-all;
  `
  div.innerHTML = `
    <h2 style="margin-bottom:12px">Promise Error</h2>
    <b>Reason:</b>\n${e.reason?.stack || e.reason}
  `
  document.body.innerHTML = ''
  document.body.appendChild(div)
})

if (Capacitor.isNativePlatform()) {
  try {
    SplashScreen.hide().catch(e => console.warn('SplashScreen hide failed:', e))
    StatusBar.setStyle({ style: Style.Dark }).catch(e => console.warn('StatusBar setStyle failed:', e))
    StatusBar.setBackgroundColor({ color: '#06060f' }).catch(e => console.warn('StatusBar setBackgroundColor failed:', e))

    CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        window.history.back()
      } else {
        CapApp.exitApp()
      }
    })
  } catch (e) {
    console.warn('Capacitor native init failed:', e)
  }
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
)