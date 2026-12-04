import { Suspense } from "react";
import { WrappedRunner } from "@/components/WrappedRunner";

export const metadata = { title: "Your Bitbucket Wrapped" };

export default function WrappedPage() {
  return (
    <Suspense>
      <WrappedRunner />
    </Suspense>
  );
}
