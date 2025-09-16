import { MainNav } from "@/components/navigation/main-nav";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, Edit, Trash2 } from "lucide-react";
import Link from "next/link";

// Mock data for demonstration
const project = {
  id: "1",
  name: "Custom Box Design",
  description: "A laser-cut box for electronics storage with precise measurements",
  settings: {
    material: {
      type: "wood",
      thickness: 3,
      name: "Baltic Birch Plywood",
    },
    dimensions: {
      width: 150,
      height: 100,
      depth: 75,
    },
    laserSettings: {
      power: 75,
      speed: 500,
      passes: 1,
    },
  },
  files: [
    {
      id: "1",
      name: "box-front.svg",
      type: "svg",
      size: 2048,
      uploadedAt: "2024-01-15T10:30:00Z",
    },
    {
      id: "2",
      name: "box-back.svg",
      type: "svg",
      size: 1856,
      uploadedAt: "2024-01-15T10:35:00Z",
    },
  ],
  createdAt: "2024-01-15T09:00:00Z",
  updatedAt: "2024-01-20T14:22:00Z",
};

interface ProjectDetailPageProps {
  params: {
    id: string;
  };
}

export default function ProjectDetailPage({ params }: ProjectDetailPageProps) {
  // In a real application, you would use params.id to fetch the project data
  console.log('Project ID:', params.id);
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b">
        <div className="container mx-auto px-4 py-4">
          <MainNav />
        </div>
      </header>

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <Button variant="ghost" size="sm" asChild className="mb-4">
            <Link href="/projects">
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to Projects
            </Link>
          </Button>

          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold tracking-tight mb-2">
                {project.name}
              </h1>
              <p className="text-muted-foreground mb-4">
                {project.description}
              </p>
            </div>

            <div className="flex gap-2">
              <Button variant="outline" size="sm">
                <Edit className="mr-2 h-4 w-4" />
                Edit
              </Button>
              <Button variant="outline" size="sm">
                <Download className="mr-2 h-4 w-4" />
                Export
              </Button>
              <Button variant="destructive" size="sm">
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Project Settings */}
          <div className="rounded-lg border bg-card text-card-foreground shadow-sm p-6">
            <h2 className="text-xl font-semibold mb-4">Project Settings</h2>

            <div className="space-y-4">
              <div>
                <h3 className="font-medium mb-2">Material</h3>
                <p className="text-sm text-muted-foreground">
                  {project.settings.material.name} - {project.settings.material.thickness}mm
                </p>
              </div>

              <div>
                <h3 className="font-medium mb-2">Dimensions</h3>
                <p className="text-sm text-muted-foreground">
                  {project.settings.dimensions.width} × {project.settings.dimensions.height} × {project.settings.dimensions.depth} mm
                </p>
              </div>

              <div>
                <h3 className="font-medium mb-2">Laser Settings</h3>
                <div className="text-sm text-muted-foreground space-y-1">
                  <p>Power: {project.settings.laserSettings.power}%</p>
                  <p>Speed: {project.settings.laserSettings.speed} mm/min</p>
                  <p>Passes: {project.settings.laserSettings.passes}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Project Files */}
          <div className="rounded-lg border bg-card text-card-foreground shadow-sm p-6">
            <h2 className="text-xl font-semibold mb-4">Project Files</h2>

            <div className="space-y-3">
              {project.files.map((file) => (
                <div
                  key={file.id}
                  className="flex items-center justify-between p-3 border rounded-md"
                >
                  <div>
                    <p className="font-medium text-sm">{file.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {(file.size / 1024).toFixed(1)} KB • {file.type.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm">
                      View
                    </Button>
                    <Button variant="ghost" size="sm">
                      <Download className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}

              <Button variant="outline" className="w-full mt-4">
                Upload New File
              </Button>
            </div>
          </div>
        </div>

        {/* Project Timeline */}
        <div className="mt-6 rounded-lg border bg-card text-card-foreground shadow-sm p-6">
          <h2 className="text-xl font-semibold mb-4">Project Timeline</h2>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>Created: {new Date(project.createdAt).toLocaleString()}</p>
            <p>Last updated: {new Date(project.updatedAt).toLocaleString()}</p>
          </div>
        </div>
      </main>
    </div>
  );
}