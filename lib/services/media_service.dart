import 'package:http/http.dart' as http;
import '../core/api_config.dart';
import '../core/api_exception.dart';
import '../core/token_storage.dart';

class MediaService {
  final TokenStorage _tokenStorage = TokenStorage();

  /// Uploads one or more image/video files to a listing. `filePaths` are
  /// local file paths (e.g. from image_picker or file_picker) — this
  /// reads each file and sends it as multipart/form-data under the
  /// "files" field, matching what the backend's multer config expects.
  Future<void> uploadMedia({
    required String listingId,
    required List<String> filePaths,
  }) async {
    final token = await _tokenStorage.getAccessToken();
    final uri = Uri.parse('${ApiConfig.baseUrl}/listings/$listingId/media');

    final request = http.MultipartRequest('POST', uri);
    if (token != null) {
      request.headers['Authorization'] = 'Bearer $token';
    }

    for (final path in filePaths) {
      request.files.add(await http.MultipartFile.fromPath('files', path));
    }

    final streamedResponse = await request.send();
    final response = await http.Response.fromStream(streamedResponse);

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        statusCode: response.statusCode,
        message: 'Failed to upload media (status ${response.statusCode}). '
            'The backend checks actual file content, not just the file '
            'extension — make sure you\'re uploading a real JPEG, PNG, '
            'WEBP, MP4, or MOV file.',
      );
    }
  }

  Future<void> deleteMedia({required String listingId, required String mediaId}) async {
    final token = await _tokenStorage.getAccessToken();
    final uri = Uri.parse('${ApiConfig.baseUrl}/listings/$listingId/media/$mediaId');

    final response = await http.delete(
      uri,
      headers: {if (token != null) 'Authorization': 'Bearer $token'},
    );

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw ApiException(
        statusCode: response.statusCode,
        message: 'Failed to delete media (status ${response.statusCode}).',
      );
    }
  }
}
