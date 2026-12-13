import '../core/api_client.dart';
import '../core/token_storage.dart';
import '../models/user.dart';

class AuthService {
  final ApiClient _client = ApiClient();
  final TokenStorage _tokenStorage = TokenStorage();

  /// Returns the new user's ID — needed for the OTP verification step.
  Future<String> signup({
    required String fullName,
    required String phoneNumber,
    required String password,
    String? email,
    String role = 'seeker',
  }) async {
    final response = await _client.post(
      '/auth/signup',
      withAuth: false,
      body: {
        'fullName': fullName,
        'phoneNumber': phoneNumber,
        'password': password,
        if (email != null && email.isNotEmpty) 'email': email,
        'role': role,
      },
    );
    return response['userId'] as String;
  }

  Future<void> verifyOtp({required String userId, required String code}) async {
    await _client.post(
      '/auth/verify-otp',
      withAuth: false,
      body: {'userId': userId, 'code': code},
    );
  }

  /// Logs in, stores both tokens, and returns the authenticated user.
  Future<User> login({required String phoneNumber, required String password}) async {
    final response = await _client.post(
      '/auth/login',
      withAuth: false,
      body: {'phoneNumber': phoneNumber, 'password': password},
    );

    await _tokenStorage.saveTokens(
      accessToken: response['accessToken'] as String,
      refreshToken: response['refreshToken'] as String,
    );

    return User.fromJson(response['user']);
  }

  Future<void> logout() async {
    await _tokenStorage.clear();
  }

  Future<bool> isLoggedIn() async {
    final token = await _tokenStorage.getAccessToken();
    return token != null;
  }
}
