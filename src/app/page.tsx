import { redirect } from "next/navigation";
import { getClientCard, getMaster } from "@/lib/auth";

// Sends each person to their part of the app.
export default async function Home() {
  if (await getMaster()) redirect("/m");
  if (await getClientCard()) redirect("/c");
  redirect("/onboarding");
}
