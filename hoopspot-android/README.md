# HoopSpot

A small Android app that holds your phone at one spot you choose, using Android's
official mock location feature. Android 12 or newer.

## Build

Needs JDK 17+ and the Android SDK (`ANDROID_HOME` set).

    ./gradlew assembleDebug

The APK lands in `app/build/outputs/apk/debug/`. It is signed with the building
machine's debug key, so an APK built on another machine needs the old one uninstalled first.

## Phone setup

1. Settings > About phone > Software information: tap **Build number** 7 times.
2. Settings > Developer options > **Select mock location app** > HoopSpot.
3. Open HoopSpot, pick a spot, press **Start here**.

## Limits

- Android marks mock locations as mock, and apps can check for that.
- Only location is changed. IP address, SIM and other devices still report as normal.

Map and search: OpenStreetMap (tiles and Nominatim). Map library: Leaflet 1.9.4 (BSD-2-Clause).
