'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { WorkflowQuickActions } from '@/components/project-management/WorkflowQuickActions';
import { PhaseProgressVisualization } from '@/components/project-management/PhaseProgressVisualization';
import { projectManagementService } from '@/services/ProjectManagementService';
import { toPhases, deriveCurrentPhase, type PhaseShape } from '@/components/project-management/pm-wiring-transforms';

export default function WorkflowPage() {
 const [phases, setPhases] = useState<PhaseShape[]>([]);
 const [loading, setLoading] = useState(true);

 useEffect(() => {
  let active = true;
  (async () => {
   try {
    setLoading(true);
    const rows = await projectManagementService.getPmPhases();
    if (active) setPhases(toPhases(rows));
   } catch {
    if (active) setPhases([]);
   } finally {
    if (active) setLoading(false);
   }
  })();
  return () => {
   active = false;
  };
 }, []);

 const hasData = phases.length > 0;
 const currentPhase = deriveCurrentPhase(phases);

 return (
  <div className="p-3 space-y-2">
   {/* Header */}
   <div className="flex items-center justify-between">
    <div className="flex items-center gap-2">
     <Link href="/project-management">
      <Button variant="ghost" className="p-0 hover:bg-transparent">
       <ArrowLeft className="w-4 h-4 text-gray-600" />
      </Button>
     </Link>
     <div>
      <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
       Manufacturing Workflow
      </h1>
      <p className="text-sm text-gray-500">
       All phases of the manufacturing workflow and the forms of each
      </p>
     </div>
    </div>
   </div>

   {/* Phase Progress Overview */}
   {loading ? (
    <div className="flex items-center justify-center py-6 text-gray-500">
     <Loader2 className="h-4 w-4 animate-spin mr-2" />
     Loading workflow phases…
    </div>
   ) : (
    <PhaseProgressVisualization
     variant="horizontal"
     showDetails={true}
     phases={hasData ? (phases as any) : undefined}
     currentPhase={hasData ? currentPhase : undefined}
    />
   )}

   {/* Quick Actions - Grid View */}
   <WorkflowQuickActions variant="grid" />

   {/* Quick Actions - List View */}
   <WorkflowQuickActions variant="list" />
  </div>
 );
}
