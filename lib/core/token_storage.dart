import 'package:shared_preferences/shared_preferences.dart';

/// Wraps shared_preferences so the rest of the app never touches the
/// storage API directly — if we later switch to flutter_secure_storage
/// for extra security, only this file needs to change.
class TokenStorage {
  static const _accessTokenKey = 'rooma_access_token';
  static const _refreshTokenKey = 'rooma_refresh_token';

  Future<void> saveTokens({
    required String accessToken,
    required String refreshToken,
  }) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_accessTokenKey, accessToken);
    await prefs.setString(_refreshTokenKey, refreshToken);
  }

  Future<String?> getAccessToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_accessTokenKey);
  }

  Future<String?> getRefreshToken() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_refreshTokenKey);
  }

  Future<void> clear() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_accessTokenKey);
    await prefs.remove(_refreshTokenKey);
  }
}
