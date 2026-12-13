/// Thrown whenever the backend responds with a non-2xx status.
/// Carries the human-readable message the backend sent, plus any
/// field-level validation issues (from the Zod validation middleware),
/// so the UI can show specific, useful errors instead of a generic one.
class ApiException implements Exception {
  final int statusCode;
  final String message;
  final List<Map<String, dynamic>>? issues;

  ApiException({
    required this.statusCode,
    required this.message,
    this.issues,
  });

  @override
  String toString() => message;
}
