import Link from "next/link";

export default function JobNotFound() {
  return (
    <div className="space-y-2">
      <p className="font-medium">This job isn&apos;t in your Sheet anymore.</p>
      <Link href="/" className="text-sm underline">
        Back to the board
      </Link>
    </div>
  );
}
