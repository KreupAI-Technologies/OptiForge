'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  LogIn,
  LogOut,
  Play,
  Pause,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Package,
  Wrench,
  PhoneCall,
  Plus,
  Minus,
  Clock,
  Shield,
  Power,
  Settings,
  HelpCircle,
  BarChart3,
  ArrowLeft,
  RefreshCw,
  Loader2,
} from 'lucide-react';
import { QualityAlertModal, SupervisorCallModal, QuickDowntimeModal, QualityAlertData, SupervisorCallData, QuickDowntimeData } from '@/components/shopfloor/ShopFloorActionModals';
import { workOrderService, WorkOrder as ServiceWorkOrder } from '@/services/work-order.service';
import { workCenterService, WorkCenter as ServiceWorkCenter } from '@/services/work-center.service';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';

// TypeScript Interfaces
interface Operator {
  id: string;
  name: string;
  photo?: string;
  employeeId: string;
}

interface WorkOrder {
  id: string;
  woNumber: string;
  productName: string;
  operationName: string;
  targetQuantity: number;
  producedQuantity: number;
  priority: 'high' | 'medium' | 'low';
  status: 'active' | 'next' | 'queued';
  cycleTime: number; // seconds
  targetCycleTime: number; // seconds
}

// Map service work order to local shopfloor format
function mapServiceWorkOrderToShopfloor(wo: ServiceWorkOrder, index: number): WorkOrder {
  const priorityMap: Record<string, WorkOrder['priority']> = {
    'Low': 'low',
    'Medium': 'medium',
    'High': 'high',
    'Critical': 'high',
  };

  return {
    id: wo.id,
    woNumber: wo.workOrderNumber,
    productName: wo.productName,
    operationName: wo.bomCode ? `BOM: ${wo.bomCode}` : 'Production',
    targetQuantity: wo.plannedQuantity,
    producedQuantity: wo.completedQuantity,
    priority: priorityMap[wo.priority] || 'medium',
    status: index === 0 ? 'next' : 'queued',
    cycleTime: 180, // Default cycle time
    targetCycleTime: 180, // Default target cycle time
  };
}

export default function ShopfloorTerminalPage() {
  const router = useRouter();
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [screen, setScreen] = useState<
    'login' | 'dashboard' | 'activeJob' | 'downtime' | 'materialRequest' | 'endShift'
  >('login');

  // Login State
  const [employeeId, setEmployeeId] = useState('');
  const [showHelp, setShowHelp] = useState(false);
  const [pin, setPin] = useState('');
  const [selectedWorkCenter, setSelectedWorkCenter] = useState('');
  const [selectedShift, setSelectedShift] = useState('');

  // Operator State
  const [operator, setOperator] = useState<Operator | null>(null);
  const [loginTime, setLoginTime] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));

  // Job State
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [activeJob, setActiveJob] = useState<WorkOrder | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [goodPartsCount, setGoodPartsCount] = useState(0);
  const [rejectCount, setRejectCount] = useState(0);
  const [reworkCount, setReworkCount] = useState(0);

  // Downtime State
  const [downtimeReason, setDowntimeReason] = useState('');
  const [downtimeSubReason, setDowntimeSubReason] = useState('');
  const [downtimeStartTime, setDowntimeStartTime] = useState('');
  const [downtimeElapsed, setDowntimeElapsed] = useState(0);
  const [downtimeRemarks, setDowntimeRemarks] = useState('');

  // Material Request State
  const [requestedMaterial, setRequestedMaterial] = useState('');
  const [requestQuantity, setRequestQuantity] = useState(0);
  const [requestUrgency, setRequestUrgency] = useState<'normal' | 'urgent'>('normal');

  // Shift Summary
  const [totalProduced, setTotalProduced] = useState(0);
  const [totalRejections, setTotalRejections] = useState(0);
  const [totalDowntime, setTotalDowntime] = useState(0);

  // Modal State
  const [isQualityAlertOpen, setIsQualityAlertOpen] = useState(false);
  const [isSupervisorCallOpen, setIsSupervisorCallOpen] = useState(false);
  const [isQuickDowntimeOpen, setIsQuickDowntimeOpen] = useState(false);

  // Loading state
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [isEndingShift, setIsEndingShift] = useState(false);

  // Work Centers from service
  const [workCenterOptions, setWorkCenterOptions] = useState<string[]>([]);
  const [loadingWorkCenters, setLoadingWorkCenters] = useState(true);

  // Shop-floor-control records (used to resolve the active record id for downtime reporting)
  const [shopFloorRecords, setShopFloorRecords] = useState<any[]>([]);

  // Locally-tracked alerts. The allowed orphan service exposes no backend
  // endpoint for "quality alert" or "request supervisor", so these are held in
  // optimistic local state until such endpoints exist.
  const [localAlerts, setLocalAlerts] = useState<any[]>([]);

  // Load shop-floor-control records on mount so downtime reporting can target a real record id.
  const loadShopFloorControl = async () => {
    try {
      const res = await ProductionOrphanService.getShopFloorControl();
      const data = Array.isArray(res) ? res : ((res as any)?.data ?? res);
      setShopFloorRecords(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('Error fetching shop-floor-control records:', err);
    }
  };

  useEffect(() => {
    loadShopFloorControl();
  }, []);

  // Fetch work centers on mount
  useEffect(() => {
    async function fetchWorkCenters() {
      try {
        const data = await workCenterService.getAllWorkCenters();
        setWorkCenterOptions(data.map((wc: ServiceWorkCenter) => wc.workCenterName));
      } catch (err) {
        console.error('Error fetching work centers:', err);
        // Do not seed fake data; leave the list empty so the dropdown is honest.
        setWorkCenterOptions([]);
      } finally {
        setLoadingWorkCenters(false);
      }
    }
    fetchWorkCenters();
  }, []);

  // Work centers loaded from the service; empty until loaded (login button is
  // disabled while loadingWorkCenters is true).
  const workCenters = workCenterOptions;

  const shifts = ['Shift 1 (06:00-14:00)', 'Shift 2 (14:00-22:00)', 'Shift 3 (22:00-06:00)'];

  const downtimeCategories = [
    {
      id: 'breakdown',
      name: 'Machine Breakdown',
      icon: AlertTriangle,
      color: 'bg-red-500',
      subReasons: [
        'Motor Failure',
        'Hydraulic Issue',
        'Electrical Problem',
        'Bearing Failure',
        'Belt Breakage',
        'Other',
      ],
    },
    {
      id: 'material',
      name: 'Material Shortage',
      icon: Package,
      color: 'bg-orange-500',
      subReasons: [
        'Stock Out',
        'Wrong Material Issued',
        'Material Quality Issue',
        'Waiting for Material',
        'Other',
      ],
    },
    {
      id: 'tool',
      name: 'Tool Change/Issue',
      icon: Wrench,
      color: 'bg-yellow-500',
      subReasons: ['Tool Breakage', 'Tool Wear', 'Scheduled Tool Change', 'Tool Not Available', 'Other'],
    },
    {
      id: 'quality',
      name: 'Quality Problem',
      icon: Shield,
      color: 'bg-purple-500',
      subReasons: [
        'Dimensional Issue',
        'Surface Defect',
        'Waiting for QC',
        'Rework Required',
        'Other',
      ],
    },
    {
      id: 'power',
      name: 'Power Failure',
      icon: Power,
      color: 'bg-blue-500',
      subReasons: ['Power Cut', 'Generator Issue', 'UPS Failure', 'Voltage Fluctuation', 'Other'],
    },
    {
      id: 'other',
      name: 'Other',
      icon: Settings,
      color: 'bg-gray-500',
      subReasons: [
        'Setup/Changeover',
        'Waiting for Crane',
        'Waiting for Maintenance',
        'Meeting',
        'Training',
        'Other',
      ],
    },
  ];

  const bomMaterials = [
    'Stainless Steel Sheet 2mm',
    'Aluminium Rod 50mm',
    'Mild Steel Plate 10mm',
    'Welding Electrode',
    'Powder Paint Black',
    'Bolt M12x50',
    'Bearing 6205',
    'Gearbox 1:10',
  ];

  // Clock update
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));

      // Update downtime elapsed
      if (screen === 'downtime' && downtimeStartTime) {
        const start = new Date(downtimeStartTime);
        const now = new Date();
        const elapsed = Math.floor((now.getTime() - start.getTime()) / 1000 / 60); // minutes
        setDowntimeElapsed(elapsed);
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [screen, downtimeStartTime]);

  // Login with service call
  const handleLogin = async () => {
    if (!employeeId || !pin || !selectedWorkCenter || !selectedShift) {
      alert('Please fill all fields');
      return;
    }

    setIsLoggingIn(true);

    try {
      // Identify the operator from the scanned/entered badge id. There is no
      // employee-lookup service in the frontend, so display the badge id itself
      // rather than a fabricated identity.
      setOperator({
        id: employeeId,
        name: `Operator ${employeeId}`,
        employeeId: employeeId,
      });

      setLoginTime(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));

      // Fetch work orders from service
      const serviceWorkOrders = await workOrderService.getAllWorkOrders();
      // Filter to only show Released or In Progress work orders
      const activeWorkOrders = serviceWorkOrders.filter(
        (wo: ServiceWorkOrder) => wo.status === 'Released' || wo.status === 'In Progress'
      );
      // Map to local format and take first 5
      const mappedWorkOrders = activeWorkOrders
        .slice(0, 5)
        .map((wo: ServiceWorkOrder, idx: number) => mapServiceWorkOrderToShopfloor(wo, idx));

      setWorkOrders(mappedWorkOrders);
      setIsLoggedIn(true);
      setScreen('dashboard');

      // Record shift clock-in (best-effort — attendance start-shift).
      try {
        await ProductionOrphanService.startShopFloorShift({
          operatorId: employeeId,
          operatorName: `Operator ${employeeId}`,
          employeeCode: employeeId,
          workCenterId: selectedWorkCenter || null,
          workCenterName: selectedWorkCenter || null,
          shift: selectedShift || null,
          clockIn: new Date().toISOString(),
        });
      } catch (shiftErr) {
        // Non-blocking: still allow the operator to work if attendance record fails.
        console.error('Error recording start-of-shift:', shiftErr);
      }

      // Play audio feedback
      playAudioFeedback('success');
    } catch (err) {
      console.error('Error during login:', err);
      alert('Failed to load work orders. Please try again.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Logout
  const handleLogout = () => {
    setIsLoggedIn(false);
    setScreen('login');
    setOperator(null);
    setEmployeeId('');
    setPin('');
    setSelectedWorkCenter('');
    setSelectedShift('');
    setWorkOrders([]);
    setActiveJob(null);
    playAudioFeedback('logout');
  };

  // Start Job
  const handleStartJob = (job: WorkOrder) => {
    setActiveJob({ ...job, status: 'active', producedQuantity: 0 });
    setGoodPartsCount(0);
    setRejectCount(0);
    setReworkCount(0);
    setScreen('activeJob');
    playAudioFeedback('success');
  };

  // Increment Good Parts
  const incrementGoodParts = () => {
    setGoodPartsCount(goodPartsCount + 1);
    if (activeJob) {
      setActiveJob({ ...activeJob, producedQuantity: activeJob.producedQuantity + 1 });
    }
    playAudioFeedback('click');
  };

  // Reject
  const handleReject = () => {
    setRejectCount(rejectCount + 1);
    playAudioFeedback('error');
  };

  // Rework
  const handleRework = () => {
    setReworkCount(reworkCount + 1);
    playAudioFeedback('warning');
  };

  // Manual Quantity Entry
  const handleManualEntry = () => {
    const qty = prompt('Enter quantity produced:');
    if (qty) {
      const quantity = parseInt(qty);
      setGoodPartsCount(goodPartsCount + quantity);
      if (activeJob) {
        setActiveJob({ ...activeJob, producedQuantity: activeJob.producedQuantity + quantity });
      }
      playAudioFeedback('success');
    }
  };

  // Resolve the shop-floor-control record id to target for operation/downtime writes.
  const resolveShopFloorRecordId = (): string | null => {
    const activeRecord =
      shopFloorRecords.find((r) => r?.status === 'active' || r?.isActive) ?? shopFloorRecords[0];
    const recordId = activeRecord?.id ?? activeRecord?._id;
    return recordId ? String(recordId) : null;
  };

  // Complete Operation
  const handleCompleteOperation = async () => {
    if (!activeJob) return;

    const confirmed = window.confirm(
      `Complete operation?\n\nProduced: ${goodPartsCount}\nRejected: ${rejectCount}\nRework: ${reworkCount}`
    );
    if (!confirmed) return;

    const recordId = resolveShopFloorRecordId();
    if (!recordId) {
      alert('No shop-floor-control record available to complete the operation against.');
      return;
    }

    try {
      await ProductionOrphanService.completeShopFloorOperation(recordId, {
        ...getModalContext(),
        goodQuantity: goodPartsCount,
        rejectQuantity: rejectCount,
        reworkQuantity: reworkCount,
        completedAt: new Date().toISOString(),
      });
      setTotalProduced(totalProduced + goodPartsCount);
      setTotalRejections(totalRejections + rejectCount);
      setActiveJob(null);
      setScreen('dashboard');
      playAudioFeedback('success');
      await loadShopFloorControl();
    } catch (err) {
      console.error('Error completing operation:', err);
      alert('Failed to complete operation. Please try again.');
    }
  };

  // Pause Production
  const handlePauseProduction = () => {
    setIsPaused(!isPaused);
    playAudioFeedback('warning');
  };

  // Log Downtime
  const handleLogDowntime = () => {
    setDowntimeStartTime(new Date().toISOString());
    setDowntimeElapsed(0);
    setDowntimeReason('');
    setDowntimeSubReason('');
    setDowntimeRemarks('');
    setScreen('downtime');
    playAudioFeedback('warning');
  };

  // End Downtime
  const handleEndDowntime = async () => {
    if (!downtimeReason || !downtimeSubReason) {
      alert('Please select downtime reason');
      return;
    }

    const recordId = resolveShopFloorRecordId();
    if (!recordId) {
      alert('No shop-floor-control record available to log downtime against.');
      return;
    }

    try {
      await ProductionOrphanService.reportShopFloorDowntime(recordId, {
        ...getModalContext(),
        reason: downtimeReason,
        subReason: downtimeSubReason,
        remarks: downtimeRemarks,
        durationMinutes: downtimeElapsed,
        startedAt: downtimeStartTime,
        reportedAt: new Date().toISOString(),
      });
      setTotalDowntime(totalDowntime + downtimeElapsed);
      setScreen('activeJob');
      playAudioFeedback('success');
      await loadShopFloorControl();
    } catch (err) {
      console.error('Error logging downtime:', err);
      alert('Failed to log downtime. Please try again.');
    }
  };

  // Material Request
  const handleMaterialRequest = () => {
    setRequestedMaterial('');
    setRequestQuantity(0);
    setRequestUrgency('normal');
    setScreen('materialRequest');
  };

  // Submit Material Request — raise a shop-floor material pull request.
  const handleSubmitMaterialRequest = async () => {
    if (!requestedMaterial || requestQuantity <= 0) {
      alert('Please select material and enter quantity');
      return;
    }

    setIsSubmittingRequest(true);
    try {
      await ProductionOrphanService.createShopFloorMaterialRequest({
        workOrderId: activeJob?.id || null,
        workOrderNumber: activeJob?.woNumber || null,
        workCenterId: selectedWorkCenter || null,
        workCenterName: selectedWorkCenter || null,
        operatorId: operator?.employeeId || null,
        operatorName: operator?.name || null,
        itemName: requestedMaterial,
        itemCode: requestedMaterial,
        quantity: requestQuantity,
        urgency: requestUrgency,
        requestedAt: new Date().toISOString(),
      });
      playAudioFeedback('success');
      alert('Material request submitted.');
      setScreen('activeJob');
    } catch (err) {
      console.error('Error submitting material request:', err);
      alert('Failed to submit material request. Please try again.');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  // End Shift
  const handleEndShift = () => {
    setScreen('endShift');
  };

  // Confirm End Shift — record an attendance/shift close with the production summary.
  const handleConfirmEndShift = async () => {
    setIsEndingShift(true);
    try {
      await ProductionOrphanService.endShopFloorShift({
        operatorId: operator?.employeeId || null,
        operatorName: operator?.name || null,
        employeeCode: operator?.employeeId || null,
        workCenterId: selectedWorkCenter || null,
        workCenterName: selectedWorkCenter || null,
        shift: selectedShift || null,
        totalProduced,
        totalRejected: totalRejections,
        totalRework: reworkCount,
        downtimeMinutes: Math.round(totalDowntime),
        clockOut: new Date().toISOString(),
      });
      playAudioFeedback('logout');
    } catch (err) {
      // Record the shift server-side best-effort; still log the operator out.
      console.error('Error recording end-of-shift:', err);
    } finally {
      setIsEndingShift(false);
      handleLogout();
    }
  };

  // Audio Feedback — short synthesized tones via the Web Audio API (no asset files needed).
  const playAudioFeedback = (type: 'success' | 'error' | 'warning' | 'click' | 'logout') => {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    // Frequency (Hz) and duration (s) per feedback type.
    const tones: Record<typeof type, { freq: number; dur: number }> = {
      success: { freq: 880, dur: 0.12 },
      error: { freq: 220, dur: 0.25 },
      warning: { freq: 440, dur: 0.18 },
      click: { freq: 660, dur: 0.05 },
      logout: { freq: 330, dur: 0.2 },
    };
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const { freq, dur } = tones[type];
      osc.frequency.value = freq;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.15, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
      osc.onended = () => ctx.close();
    } catch {
      // Audio is a non-critical enhancement; ignore playback failures.
    }
  };

  // Modal Handlers
  const handleQualityAlert = () => {
    setIsQualityAlertOpen(true);
  };

  const handleQualityAlertSubmit = async (alertData: QualityAlertData) => {
    // Raise the quality alert as an andon-line event (andon-lines endpoint exists).
    try {
      await ProductionOrphanService.createAndonLine({
        type: 'quality-alert',
        ...getModalContext(),
        data: alertData,
        createdAt: new Date().toISOString(),
      });
      setLocalAlerts((prev) => [
        ...prev,
        { type: 'quality-alert', createdAt: new Date().toISOString(), ...getModalContext(), data: alertData },
      ]);
      setIsQualityAlertOpen(false);
    } catch (err) {
      console.error('Error raising quality alert:', err);
      alert('Failed to raise quality alert. Please try again.');
    }
  };

  const handleCallSupervisor = () => {
    setIsSupervisorCallOpen(true);
  };

  const handleSupervisorCallSubmit = async (request: SupervisorCallData) => {
    // Raise the supervisor call as an andon-line event (andon-lines endpoint exists).
    try {
      await ProductionOrphanService.createAndonLine({
        type: 'supervisor-call',
        ...getModalContext(),
        data: request,
        createdAt: new Date().toISOString(),
      });
      setLocalAlerts((prev) => [
        ...prev,
        { type: 'supervisor-call', createdAt: new Date().toISOString(), ...getModalContext(), data: request },
      ]);
      setIsSupervisorCallOpen(false);
    } catch (err) {
      console.error('Error calling supervisor:', err);
      alert('Failed to notify supervisor. Please try again.');
    }
  };

  const handleQuickDowntime = () => {
    setIsQuickDowntimeOpen(true);
  };

  const handleQuickDowntimeSubmit = async (downtime: QuickDowntimeData) => {
    try {
      // Target the active shop-floor-control record; fall back to the first loaded record's id.
      const activeRecord =
        shopFloorRecords.find((r) => r?.status === 'active' || r?.isActive) ?? shopFloorRecords[0];
      const recordId = activeRecord?.id ?? activeRecord?._id;
      if (!recordId) {
        alert('No shop-floor-control record available to log downtime against.');
        return;
      }
      await ProductionOrphanService.reportShopFloorDowntime(String(recordId), {
        ...downtime,
        ...getModalContext(),
        reportedAt: new Date().toISOString(),
      });
      // Refresh loaded shop-floor-control data after logging downtime.
      await loadShopFloorControl();
      alert('Downtime logged successfully.');
    } catch (err) {
      console.error('Error logging downtime:', err);
      alert('Failed to log downtime. Please try again.');
    } finally {
      setIsQuickDowntimeOpen(false);
    }
  };

  // Create context object for modals
  const getModalContext = () => ({
    workOrderId: activeJob?.woNumber || '',
    operatorId: operator?.employeeId || '',
    stationId: selectedWorkCenter || 'STATION-01' // Use selected work center
  });

  // Login Screen
  if (screen === 'login') {
    return (
      <div className="min-h-screen flex items-center justify-center p-3 bg-white border-b border-gray-200 text-gray-900">
        <div className="bg-white rounded-lg p-3 max-w-2xl w-full">
          {/* Header */}
          <div className="text-center mb-2">
            <h1 className="text-xl font-semibold text-gray-900 mb-2">Shopfloor Terminal</h1>
            <p className="text-gray-600 text-xl">Production Floor A</p>
          </div>

          {/* Login Form */}
          <div className="space-y-3">
            <div>
              <label className="block text-xl font-semibold text-gray-700 mb-3">
                Employee ID / Badge
              </label>
              <input
                type="text"
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter Employee ID"
              />
            </div>

            <div>
              <label className="block text-xl font-semibold text-gray-700 mb-3">PIN / Password</label>
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter PIN"
              />
            </div>

            <div>
              <label className="block text-xl font-semibold text-gray-700 mb-3">Work Center</label>
              <select
                value={selectedWorkCenter}
                onChange={(e) => setSelectedWorkCenter(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select Work Center</option>
                {workCenters.map((wc) => (
                  <option key={wc} value={wc}>
                    {wc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xl font-semibold text-gray-700 mb-3">Shift</label>
              <select
                value={selectedShift}
                onChange={(e) => setSelectedShift(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select Shift</option>
                {shifts.map((shift) => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </div>

            <Button
              onClick={handleLogin}
              disabled={isLoggingIn || loadingWorkCenters}
              className="w-full"
            >
              {isLoggingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Logging in...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Login to Shopfloor</span>
                </>
              )}
            </Button>
          </div>

          {/* Help */}
          <div className="mt-3 text-center">
            <button
              onClick={() => setShowHelp((v) => !v)}
              className="inline-flex items-center space-x-2 text-blue-600 hover:text-blue-700"
              aria-expanded={showHelp}
            >
              <HelpCircle className="w-4 h-4" />
              <span className="text-base">Need Help?</span>
            </button>
            {showHelp && (
              <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3 text-left text-base text-gray-700 space-y-1">
                <p>Sign in with the employee ID on your badge and the PIN set by HR.</p>
                <p>Forgotten your PIN or locked out? Ask your shift supervisor or HR to reset it.</p>
                <p>The terminal works only for employees assigned to this production floor.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Dashboard Screen
  if (screen === 'dashboard') {
    return (
      <div className="min-h-screen bg-gray-100 p-3">
        {/* Header */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{operator?.name}</h2>
                <p className="text-gray-600 text-xl">{operator?.employeeId}</p>
                <p className="text-gray-500 text-base">{selectedWorkCenter}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-xl font-semibold text-gray-900 mb-2">{currentTime}</div>
              <p className="text-gray-600 text-base">{selectedShift}</p>
              <p className="text-gray-500">Logged in: {loginTime}</p>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-3 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-green-700 text-xl mb-2">Produced Today</p>
                <p className="text-xl font-semibold">{totalProduced}</p>
              </div>
              <CheckCircle2 className="w-4 h-4 text-green-700" />
            </div>
          </div>
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-700 text-xl mb-2">Rejections</p>
                <p className="text-xl font-semibold">{totalRejections}</p>
              </div>
              <XCircle className="w-4 h-4 text-red-700" />
            </div>
          </div>
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-orange-700 text-xl mb-2">Downtime (min)</p>
                <p className="text-xl font-semibold">{totalDowntime}</p>
              </div>
              <Clock className="w-4 h-4 text-orange-700" />
            </div>
          </div>
        </div>

        {/* Job Queue */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Your Job Queue</h3>
          <div className="space-y-2">
            {workOrders.map((job) => (
              <div
                key={job.id}
                className={`border-2 rounded-lg p-3 ${
                  job.status === 'active'
                    ? 'border-green-500 bg-green-50'
                    : job.status === 'next'
                    ? 'border-yellow-500 bg-yellow-50'
                    : 'border-gray-300 bg-gray-50'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3 mb-2">
                      <h4 className="text-sm font-semibold text-gray-900">{job.woNumber}</h4>
                      <span
                        className={`px-1.5 py-0.5 rounded text-xs font-semibold ${
                          job.priority === 'high'
                            ? 'bg-red-200 text-red-800'
                            : job.priority === 'medium'
                            ? 'bg-yellow-200 text-yellow-800'
                            : 'bg-blue-200 text-blue-800'
                        }`}
                      >
                        {(job.priority ?? '').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xl text-gray-700 mb-1">{job.productName}</p>
                    <p className="text-base text-gray-600">{job.operationName}</p>
                    <p className="text-base text-gray-600">
                      Target: {job.targetQuantity} | Cycle Time: {Math.floor(job.targetCycleTime / 60)}:{String(job.targetCycleTime % 60).padStart(2, '0')}
                    </p>
                  </div>
                  <Button
                    onClick={() => handleStartJob(job)}
                  >
                    <Play />
                    <span>Start</span>
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={handleEndShift}
          >
            <Clock />
            <span>End Shift</span>
          </Button>
          <Button
            variant="destructive"
            onClick={handleLogout}
          >
            <LogOut />
            <span>Logout</span>
          </Button>
        </div>
      </div>
    );
  }

  // Active Job Screen
  if (screen === 'activeJob') {
    const progress = activeJob ? (activeJob.producedQuantity / activeJob.targetQuantity) * 100 : 0;

    return (
      <div className="min-h-screen  p-3">
        {/* Header */}
        <div className="rounded-lg p-3 mb-2 bg-white border border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => setScreen('dashboard')}
            >
              <ArrowLeft />
              <span className="text-xl">Back to Jobs</span>
            </Button>
            <div className="text-center flex-1">
              <h2 className="text-base font-semibold mb-2">{activeJob?.woNumber}</h2>
              <p className="text-xl text-gray-600">{activeJob?.productName}</p>
              <p className="text-xl text-gray-600">{activeJob?.operationName}</p>
            </div>
            <div className="text-xl font-semibold">{currentTime}</div>
          </div>
        </div>

        {/* Production Counter - Large Display */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <div className="text-center mb-2">
            <p className="text-xl text-gray-600 mb-2">Produced Quantity</p>
            <div className="text-9xl font-semibold text-blue-600 mb-2">{goodPartsCount}</div>
            <div className="w-full bg-gray-200 rounded-full h-8">
              <div
                className="bg-blue-600 h-8 rounded-full"
                style={{ width: `${Math.min(progress, 100)}%` }}
              ></div>
            </div>
            <p className="text-xl text-gray-600 mt-3">
              Target: {activeJob?.targetQuantity} ({progress.toFixed(1)}%)
            </p>
          </div>

          {/* Production Entry Buttons */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={incrementGoodParts}
             className="h-auto whitespace-normal flex-col">
              <Plus />
              <div className="text-left">
                <div className="text-xl font-semibold">Good Part</div>
                <div className="text-xl text-green-700">Click to add +1</div>
              </div>
            </Button>

            <Button
              variant="destructive"
              onClick={handleReject}
             className="h-auto whitespace-normal flex-col">
              <XCircle />
              <div className="text-left">
                <div className="text-xl font-semibold">Reject</div>
                <div className="text-xl text-red-700">Count: {rejectCount}</div>
              </div>
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-3">
            <Button
              onClick={handleRework}
             className="h-auto whitespace-normal flex-col">
              <RefreshCw />
              <div className="text-left">
                <div className="text-xl font-semibold">Rework</div>
                <div className="text-xl text-orange-700">Count: {reworkCount}</div>
              </div>
            </Button>

            <Button
              onClick={handleManualEntry}
             className="h-auto whitespace-normal flex-col">
              <BarChart3 />
              <div className="text-left">
                <div className="text-xl font-semibold">Manual Entry</div>
                <div className="text-xl text-purple-700">Enter quantity</div>
              </div>
            </Button>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-3 gap-2 mb-2">
          <button
            onClick={handlePauseProduction}
            className={`flex items-center justify-center space-x-3 px-8 py-8 rounded-lg hover:opacity-90 transition-colors text-xl font-semibold ${
              isPaused ? 'bg-green-600 text-white' : 'bg-yellow-600 text-white'
            }`}
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
            <span>{isPaused ? 'Resume' : 'Pause'}</span>
          </button>

          <Button
            variant="destructive"
            onClick={handleLogDowntime}
          >
            <AlertTriangle />
            <span>Log Downtime</span>
          </Button>

          <Button
            onClick={handleMaterialRequest}
          >
            <Package />
            <span>Material Request</span>
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={handleQualityAlert}
          >
            <Shield />
            <span>Quality Alert</span>
          </Button>

          <Button
            onClick={handleCallSupervisor}
          >
            <PhoneCall />
            <span>Call Supervisor</span>
          </Button>
        </div>

        {/* Complete Operation */}
        <div className="mt-3">
          <Button
            onClick={handleCompleteOperation}
            className="w-full"
          >
            <CheckCircle2 />
            <span>Complete Operation</span>
          </Button>
        </div>
      </div>
    );
  }

  // Downtime Entry Screen
  if (screen === 'downtime') {
    return (
      <div className="min-h-screen  p-3">
        {/* Header */}
        <div className="rounded-lg p-3 mb-2 bg-white border border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => setScreen('activeJob')}
            >
              <ArrowLeft />
              <span className="text-xl">Back</span>
            </Button>
            <h2 className="text-base font-semibold">Log Downtime</h2>
            <div className="text-right">
              <div className="text-xl font-semibold">{currentTime}</div>
              <div className="text-xl text-gray-600 mt-2">
                Elapsed: {downtimeElapsed} min
              </div>
            </div>
          </div>
        </div>

        {/* Downtime Categories - Large Buttons */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Select Downtime Reason</h3>
          <div className="grid grid-cols-2 gap-2">
            {downtimeCategories.map((category) => (
              <button
                key={category.id}
                onClick={() => setDowntimeReason(category.id)}
                className={`flex items-center space-x-3 px-10 py-12 rounded-lg ${
                  downtimeReason === category.id
                    ? `${category.color} text-white ring-8 ring-blue-400`
                    : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                }`}
              >
                <category.icon className="w-4 h-4" />
                <span className="text-xl font-semibold">{category.name}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Sub-Reasons */}
        {downtimeReason && (
          <div className="bg-white rounded-lg p-3 mb-2">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Select Specific Reason</h3>
            <div className="grid grid-cols-2 gap-2">
              {downtimeCategories
                .find((cat) => cat.id === downtimeReason)
                ?.subReasons.map((reason) => (
                  <button
                    key={reason}
                    onClick={() => setDowntimeSubReason(reason)}
                    className={`px-8 py-2 rounded-lg text-xl font-semibold ${
                      downtimeSubReason === reason
                        ? 'bg-blue-600 text-white ring-4 ring-blue-400'
                        : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                    }`}
                  >
                    {reason}
                  </button>
                ))}
            </div>
          </div>
        )}

        {/* Remarks */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Remarks (Optional)</h3>
          <textarea
            value={downtimeRemarks}
            onChange={(e) => setDowntimeRemarks(e.target.value)}
            rows={4}
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            placeholder="Additional remarks..."
          />
        </div>

        {/* End Downtime */}
        <Button
          onClick={handleEndDowntime}
          className="w-full"
        >
          <CheckCircle2 />
          <span>End Downtime & Resume Production</span>
        </Button>
      </div>
    );
  }

  // Material Request Screen
  if (screen === 'materialRequest') {
    return (
      <div className="min-h-screen  p-3">
        {/* Header */}
        <div className="rounded-lg p-3 mb-2 bg-white border border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              onClick={() => setScreen('activeJob')}
            >
              <ArrowLeft />
              <span className="text-xl">Back</span>
            </Button>
            <h2 className="text-base font-semibold">Material Request</h2>
            <div className="text-xl font-semibold">{currentTime}</div>
          </div>
        </div>

        {/* Material Selection */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Select Material</h3>
          <div className="grid grid-cols-2 gap-2">
            {bomMaterials.map((material) => (
              <button
                key={material}
                onClick={() => setRequestedMaterial(material)}
                className={`px-8 py-8 rounded-lg text-xl font-semibold ${
                  requestedMaterial === material
                    ? 'bg-blue-600 text-white ring-4 ring-blue-400'
                    : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
                }`}
              >
                {material}
              </button>
            ))}
          </div>
        </div>

        {/* Quantity Entry */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Request Quantity</h3>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setRequestQuantity(Math.max(0, requestQuantity - 10))}
              className="w-20 h-20 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors flex items-center justify-center"
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              type="number"
              value={requestQuantity}
              onChange={(e) => setRequestQuantity(parseInt(e.target.value) || 0)}
              className="h-8 flex-1 text-center rounded border border-gray-300 px-2 text-sm"
            />
            <button
              onClick={() => setRequestQuantity(requestQuantity + 10)}
              className="w-20 h-20 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center justify-center"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Urgency */}
        <div className="bg-white rounded-lg p-3 mb-2">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Urgency Level</h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => setRequestUrgency('normal')}
              className={`px-10 py-10 rounded-lg text-xl font-semibold ${
                requestUrgency === 'normal'
                  ? 'bg-blue-600 text-white ring-4 ring-blue-400'
                  : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
              }`}
            >
              Normal
            </button>
            <button
              onClick={() => setRequestUrgency('urgent')}
              className={`px-10 py-10 rounded-lg text-xl font-semibold ${
                requestUrgency === 'urgent'
                  ? 'bg-red-600 text-white ring-4 ring-red-400'
                  : 'bg-gray-100 text-gray-900 hover:bg-gray-200'
              }`}
            >
              Urgent
            </button>
          </div>
        </div>

        {/* Submit */}
        <Button
          onClick={handleSubmitMaterialRequest}
          disabled={isSubmittingRequest}
          className="w-full"
        >
          <CheckCircle2 />
          <span>{isSubmittingRequest ? 'Submitting…' : 'Submit Material Request'}</span>
        </Button>
      </div>
    );
  }

  // End Shift Screen
  if (screen === 'endShift') {
    return (
      <div className="min-h-screen flex items-center justify-center p-3 bg-white border-b border-gray-200 text-gray-900">
        <div className="bg-white rounded-lg p-3 max-w-2xl w-full">
          {/* Header */}
          <div className="text-center mb-2">
            <Clock className="w-4 h-4 text-orange-600 mb-2" />
            <h1 className="text-xl font-semibold text-gray-900 mb-2">End of Shift Summary</h1>
            <p className="text-gray-600 text-xl">{selectedShift}</p>
          </div>

          {/* Summary Stats */}
          <div className="space-y-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <CheckCircle2 className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-gray-600 text-xl">Total Produced</p>
                    <p className="text-xl font-semibold text-gray-900">{totalProduced}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <XCircle className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-gray-600 text-xl">Total Rejections</p>
                    <p className="text-xl font-semibold text-gray-900">{totalRejections}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <AlertTriangle className="h-4 w-4 text-gray-400" />
                  <div>
                    <p className="text-gray-600 text-xl">Total Downtime</p>
                    <p className="text-xl font-semibold text-gray-900">{totalDowntime} minutes</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="ghost"
              onClick={() => setScreen('dashboard')}
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmEndShift}
              disabled={isEndingShift}
            >
              {isEndingShift ? 'Ending Shift…' : 'Confirm & Logout'}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Modal Components */}
      <QualityAlertModal
        isOpen={isQualityAlertOpen}
        onClose={() => setIsQualityAlertOpen(false)}
        onSubmit={handleQualityAlertSubmit}
        context={getModalContext()}
      />

      <SupervisorCallModal
        isOpen={isSupervisorCallOpen}
        onClose={() => setIsSupervisorCallOpen(false)}
        onSubmit={handleSupervisorCallSubmit}
        context={getModalContext()}
      />

      <QuickDowntimeModal
        isOpen={isQuickDowntimeOpen}
        onClose={() => setIsQuickDowntimeOpen(false)}
        onSubmit={handleQuickDowntimeSubmit}
        context={getModalContext()}
      />
    </>
  );
}
