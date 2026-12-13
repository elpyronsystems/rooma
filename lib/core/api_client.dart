import 'dart:convert';
import 'package:http/http.dart' as http;
import 'api_config.dart';
import 'api_exception.dart';
import 'token_storage.dart';

/// Thin wrapper around package:http that every service (auth, listings,
/// bookings, etc.) builds on. Handles:
/// - Prefixing requests with the backend base URL
/// - Attaching the JWT access token automatically when present
/// - Parsing JSON responses
/// - Turning non-2xx responses into a single, consistent ApiException
class ApiClient {
  final TokenStorage _tokenStorage = TokenStorage();

  Future<Map<String, String>> _buildHeaders({bool withAuth = true}) async {
    final headers = <String, String>{'Content-Type': 'application/json'};

    if (withAuth) {
      final token = await _tokenStorage.getAccessToken();
      if (token != null) {
        headers['Authorization'] = 'Bearer $token';
      }
    }

    return headers;
  }

  dynamic _handleResponse(http.Response response) {
    final isJson = response.headers['content-type']?.contains('application/json') ?? false;
    final body = isJson && response.body.isNotEmpty ? jsonDecode(response.body) : null;

    if (response.statusCode >= 200 && response.statusCode < 300) {
      return body;
    }

    final message = (body is Map && body['error'] is String)
        ? body['error'] as String
        : 'Request failed with status ${response.statusCode}';

    final issues = (body is Map && body['issues'] is List)
        ? List<Map<String, dynamic>>.from(body['issues'])
        : null;

    throw ApiException(statusCode: response.statusCode, message: message, issues: issues);
  }

  Future<dynamic> get(String path, {bool withAuth = true}) async {
    final headers = await _buildHeaders(withAuth: withAuth);
    final response = await http.get(Uri.parse('${ApiConfig.baseUrl}$path'), headers: headers);
    return _handleResponse(response);
  }

  Future<dynamic> post(String path, {Map<String, dynamic>? body, bool withAuth = true}) async {
    final headers = await _buildHeaders(withAuth: withAuth);
    final response = await http.post(
      Uri.parse('${ApiConfig.baseUrl}$path'),
      headers: headers,
      body: body != null ? jsonEncode(body) : null,
    );
    return _handleResponse(response);
  }

  Future<dynamic> patch(String path, {Map<String, dynamic>? body, bool withAuth = true}) async {
    final headers = await _buildHeaders(withAuth: withAuth);
    final response = await http.patch(
      Uri.parse('${ApiConfig.baseUrl}$path'),
      headers: headers,
      body: body != null ? jsonEncode(body) : null,
    );
    return _handleResponse(response);
  }

  Future<dynamic> delete(String path, {bool withAuth = true}) async {
    final headers = await _buildHeaders(withAuth: withAuth);
    final response = await http.delete(Uri.parse('${ApiConfig.baseUrl}$path'), headers: headers);
    return _handleResponse(response);
  }
}
