import { authedFetch } from "./client";
import { ApiError } from "./apiError";

export type DocumentType = "ownership_deed" | "land_title" | "id_verification" | "other";

export async function uploadListingDocuments(
  listingId: string,
  files: File[],
  docType: DocumentType
): Promise<void> {
  const formData = new FormData();
  files.forEach((file) => formData.append("files", file));
  formData.append("docType", docType);

  const response = await authedFetch(`/listings/${listingId}/documents`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : `Upload failed with status ${response.status}`;
    throw new ApiError(response.status, message);
  }
}
