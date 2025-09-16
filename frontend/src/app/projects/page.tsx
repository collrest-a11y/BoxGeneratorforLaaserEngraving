import { Button } from "@/components/ui/button";
import { MainNav } from "@/components/navigation/main-nav";
import Link from "next/link";
import { Plus, Folder, Calendar } from "lucide-react";

// Mock data for demonstration
const projects = [
  {
    id: "1",
    name: "Custom Box Design",
    description: "A laser-cut box for electronics storage",
    createdAt: "2024-01-15",
    updatedAt: "2024-01-20",
  },
  {
    id: "2",
    name: "Decorative Panel",
    description: "Ornamental wall panel with intricate patterns",
    createdAt: "2024-01-10",
    updatedAt: "2024-01-18",
  },
];

export default function ProjectsPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <MainNav />
            <Button asChild>
              <Link href="/projects/new">
                <Plus className="mr-2 h-4 w-4" />
                New Project
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Projects</h1>
            <p className="text-muted-foreground">
              Manage your laser engraving projects
            </p>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="text-center py-12">
            <Folder className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No projects yet</h3>
            <p className="text-muted-foreground mb-4">
              Get started by creating your first laser engraving project.
            </p>
            <Button asChild>
              <Link href="/projects/new">
                <Plus className="mr-2 h-4 w-4" />
                Create Project
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <div
                key={project.id}
                className="rounded-lg border bg-card text-card-foreground shadow-sm p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-lg">{project.name}</h3>
                  <Folder className="h-5 w-5 text-muted-foreground" />
                </div>

                <p className="text-muted-foreground text-sm mb-4 line-clamp-2">
                  {project.description}
                </p>

                <div className="flex items-center text-xs text-muted-foreground mb-4">
                  <Calendar className="mr-1 h-3 w-3" />
                  Updated {new Date(project.updatedAt).toLocaleDateString()}
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/projects/${project.id}`}>
                      View
                    </Link>
                  </Button>
                  <Button variant="outline" size="sm">
                    Edit
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}