export async function initCapacitor() {
  try {
    const { Capacitor } = await import('@capacitor/core')
    if (!Capacitor.isNativePlatform()) return

    try {
      const { SplashScreen } = 
        await import('@capacitor/splash-screen')
      await SplashScreen.hide()
    } catch(e) {
      console.warn('SplashScreen:', e.message)
    }

    try {
      const { StatusBar, Style } = 
        await import('@capacitor/status-bar')
      await StatusBar.setStyle({ style: Style.Dark })
      await StatusBar.setBackgroundColor({ 
        color: '#ffffff' 
      })
    } catch(e) {
      console.warn('StatusBar:', e.message)
    }

    try {
      const { App } = await import('@capacitor/app')
      App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack) {
          window.history.back()
        } else {
          App.exitApp()
        }
      })
    } catch(e) {
      console.warn('App listener:', e.message)
    }

  } catch(e) {
    console.warn('Capacitor init error:', e)
  }
}

initCapacitor()