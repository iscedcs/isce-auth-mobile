import {
  S3Client,
  PutObjectCommand,
  ObjectCannedACL,
} from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { MAX_IMAGE_BYTES, detectImageType, newImageName } from "@/lib/image-type";

/** Room for the form's own wrapping around a picture of the largest size. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

const refuse = (error: string, status: number) =>
  NextResponse.json({ error }, { status });

/**
 * Stores a picture in ISCE's public image storage. The Fiscus app and website
 * call this without a sign-in token, so it can't ask for one yet: see
 * docs/specs/upload-limits.md.
 */
export async function POST(request: Request) {
  try {
    const declared = Number(request.headers.get("content-length"));
    if (declared > MAX_IMAGE_BYTES + FORM_OVERHEAD_BYTES) {
      return refuse("Use a picture under 4 MB.", 413);
    }

    const formData = await request.formData().catch(() => null);
    const file = formData?.get("file");

    if (!(file instanceof File)) {
      return refuse("No file uploaded", 400);
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return refuse("Use a picture under 4 MB.", 413);
    }

    const body = Buffer.from(await file.arrayBuffer());
    const type = detectImageType(body);
    if (!type) {
      return refuse("Use a JPG, PNG, WebP or GIF picture.", 415);
    }

    const s3Client = new S3Client({
      endpoint: process.env.S3_ENDPOINT!,
      region: "fra1",
      credentials: {
        accessKeyId: process.env.ACCESS_KEY_ID!,
        secretAccessKey: process.env.SECRET_KEY!,
      },
      forcePathStyle: true,
    });

    const uploadParams = {
      Bucket: "isce-image",
      Key: newImageName(type.ext),
      Body: body,
      ContentType: type.mime,
      ACL: "public-read" as ObjectCannedACL,
    };

    await s3Client.send(new PutObjectCommand(uploadParams));
    const endpointHost = new URL(process.env.S3_ENDPOINT!).host; // Should be fra1.digitaloceanspaces.com
    if (!endpointHost) {
      throw new Error("Failed to parse S3_ENDPOINT host");
    }

    const imageUrl = `https://${uploadParams.Bucket}.${endpointHost}/${uploadParams.Key}`;

    return NextResponse.json({ success: true, url: imageUrl }, { status: 200 });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to upload image" },
      { status: 500 }
    );
  }
}
