"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MainNav } from "@/components/navigation/main-nav";
import { ProjectForm } from "@/components/forms/project-form";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";

export default function NewProjectPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (values: any) => {
    setIsLoading(true);

    try {
      // TODO: Replace with actual API call
      console.log("Creating project:", values);

      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Redirect to projects page
      router.push("/projects");
    } catch (error) {
      console.error("Failed to create project:", error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <MainNav />
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-2xl">
        <div className="mb-8">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link href="/projects">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Projects
            </Link>
          </Button>

          <h1 className="text-3xl font-bold tracking-tight mb-2">
            Create New Project
          </h1>
          <p className="text-muted-foreground">
            Set up your laser engraving project with material specifications and dimensions.
          </p>
        </div>

        <div className="rounded-lg border bg-card text-card-foreground shadow-sm p-6">
          <ProjectForm onSubmit={handleSubmit} isLoading={isLoading} />
        </div>
      </main>
    </div>
  );
}