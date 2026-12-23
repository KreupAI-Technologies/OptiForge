'use client'

import { buttonVariants } from '@/components/ui/button';
import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { ProjectGantt } from '@/components/project-management/ProjectGantt'
import { projectManagementService, Project } from '@/services/ProjectManagementService'

export default function ProjectGanttPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise)
  const [project, setProject] = useState<Project | null>(null)

  useEffect(() => {
    projectManagementService
      .getProject(params.id)
      .then(setProject)
      .catch(() => setProject(null))
  }, [params.id])

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center gap-3">
        <Link href="/project-management" className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
          <ArrowLeft />
        </Link>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{project?.name || 'Project'} - Gantt Chart</h1>
          <p className="text-gray-500 mt-1">{project?.projectCode || params.id} • Drag bars to reschedule; changes are saved</p>
        </div>
      </div>
      <ProjectGantt projectId={params.id} />
    </div>
  )
}
