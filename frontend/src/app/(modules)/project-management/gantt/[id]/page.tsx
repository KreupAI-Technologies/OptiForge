'use client'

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
    <div className="p-6 space-y-2">
      <div className="flex items-center gap-4">
        <Link href="/project-management" className="p-2 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{project?.name || 'Project'} - Gantt Chart</h1>
          <p className="text-gray-500 mt-1">{project?.projectCode || params.id} • Drag bars to reschedule; changes are saved</p>
        </div>
      </div>
      <ProjectGantt projectId={params.id} />
    </div>
  )
}
