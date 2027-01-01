import { Suspense } from "react";
import { Contract } from "@/components/auction";

async function Load({ params }: Pick<PageProps<"/[lang]/contract/[id]">, "params">) {
  return <Contract id={(await params).id} />;
}
export default function Page({ params }: PageProps<"/[lang]/contract/[id]">) {
  return <Suspense><Load params={params} /></Suspense>;
}
