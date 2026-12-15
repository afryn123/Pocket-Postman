# Keep Lynx native modules and their bridged methods.
-keep class * extends com.lynx.jsbridge.LynxModule { *; }
-keepclassmembers class * {
    @com.lynx.jsbridge.LynxMethod *;
}
-keep class com.lynx.** { *; }
