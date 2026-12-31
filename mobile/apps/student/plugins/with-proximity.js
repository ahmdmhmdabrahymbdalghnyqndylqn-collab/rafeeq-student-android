const { withMainApplication } = require('expo/config-plugins');
module.exports = (config) =>
  withMainApplication(config, (mod) => {
    const marker = 'PackageList(this).packages.apply {';
    const src = mod.modResults.contents;
    if (src.includes('class RafeeqProximity(')) return mod;
    if (!src.includes(marker)) throw new Error('Unsupported Android package list');
    mod.modResults.contents =
      src.replace(marker, marker + '\n          add(RafeeqProximityPackage())') +
      `
private class RafeeqProximityPackage : com.facebook.react.ReactPackage {
  override fun createNativeModules(reactContext: com.facebook.react.bridge.ReactApplicationContext) =
    listOf<com.facebook.react.bridge.NativeModule>(RafeeqProximity(reactContext))
  override fun createViewManagers(reactContext: com.facebook.react.bridge.ReactApplicationContext) =
    emptyList<com.facebook.react.uimanager.ViewManager<in Nothing, in Nothing>>()
}

private class RafeeqProximity(private val ctx: com.facebook.react.bridge.ReactApplicationContext) :
  com.facebook.react.bridge.ReactContextBaseJavaModule(ctx), android.hardware.SensorEventListener {
  private val manager = ctx.getSystemService(android.hardware.SensorManager::class.java)
  private val audio = ctx.getSystemService(android.media.AudioManager::class.java)
  override fun getName() = "RafeeqProximity"

  @com.facebook.react.bridge.ReactMethod
  fun protect(enabled: Boolean) {
    ctx.runOnUiQueueThread {
      val window = ctx.currentActivity?.window
      val flag = android.view.WindowManager.LayoutParams.FLAG_SECURE
      if (enabled) window?.addFlags(flag) else window?.clearFlags(flag)
    }
  }

  @com.facebook.react.bridge.ReactMethod
  fun watch(enabled: Boolean) {
    manager?.unregisterListener(this)
    if (!enabled) return
    val sensor = manager?.getDefaultSensor(android.hardware.Sensor.TYPE_PROXIMITY) ?: return
    manager?.registerListener(this, sensor, android.hardware.SensorManager.SENSOR_DELAY_NORMAL)
  }
  override fun invalidate() {
    watch(false)
    super.invalidate()
  }
  override fun onAccuracyChanged(sensor: android.hardware.Sensor?, accuracy: Int) {}
  override fun onSensorChanged(event: android.hardware.SensorEvent) {
    if (!ctx.hasActiveReactInstance()) return
    val external = audio?.getDevices(android.media.AudioManager.GET_DEVICES_OUTPUTS)?.any {
      it.type in setOf(3,4,7,8,11,22,23,26,27)
    } ?: true
    if (external) return
    val near = event.values[0] < minOf(event.sensor.maximumRange, 5f)
    ctx.getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
       .emit("rafeeq-near", near)
  }
}
`;
    return mod;
  });
