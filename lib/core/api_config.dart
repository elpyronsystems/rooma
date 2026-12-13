/// Central place for backend connection settings.
///
/// While developing locally:
/// - Android emulator: use 10.0.2.2 instead of localhost (the emulator
///   runs in its own virtual network, and localhost there means the
///   emulator itself, not your computer).
/// - iOS simulator / Windows desktop / web (run on the same machine):
///   localhost works as-is.
/// - A real physical phone on the same WiFi: use your computer's actual
///   local IP address (e.g. 192.168.1.42), not localhost.
class ApiConfig {
  // TODO: swap this for your deployed backend URL once Eliakim provisions
  // hosting (e.g. https://api.rooma.elpi.dev). Keeping it here as a single
  // switch point means the rest of the app never needs to change.
  static const String baseUrl = "http://10.0.2.2:4000/api";
}
