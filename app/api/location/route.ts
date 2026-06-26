import { NextResponse } from "next/server";

export async function GET() {
  const apiKey = process.env.IPDATA_API_KEY || "";
  if (!apiKey) {
    return NextResponse.json({ country: "Unknown" });
  }

  try {
    const response = await fetch(
      `https://api.ipdata.co/country_name?api-key=${apiKey}`
    );
    if (!response.ok) {
      return NextResponse.json({ country: "Unknown" });
    }
    const country = await response.text();
    return NextResponse.json({ country });
  } catch {
    return NextResponse.json({ country: "Unknown" });
  }
}
