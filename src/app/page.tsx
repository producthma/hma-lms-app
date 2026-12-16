import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function HomePage() {
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-24">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <CardTitle>KPI-Linked Training & Performance Tool</CardTitle>
          <CardDescription>Phase 0 scaffold</CardDescription>
        </CardHeader>
        <CardContent>
          <p>Application features arrive in later phases.</p>
        </CardContent>
      </Card>
    </main>
  );
}
