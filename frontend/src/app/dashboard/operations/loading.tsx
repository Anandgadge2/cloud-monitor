import { TablePageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <TablePageSkeleton rows={5} cols={6} showKpis={true} showTabs={true} />;
}
