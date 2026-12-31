"use client";

import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Calendar,
  Clock,
  Save,
  X,
  AlertTriangle,
  CheckCircle,
  Package,
  Plus,
  GripVertical,
  Zap,
  Wrench,
  RefreshCw,
  Send,
  AlertCircle,
} from 'lucide-react';
import { ListSelect } from '@/components/ui/ListSelect';
import { ALGORITHMS, sequenceWorkOrders } from '@/lib/schedule-sequence';
import { daysOf, loadScheduleForm, publishScheduleForm, saveScheduleForm, type FormWorkCenter, type FormWorkOrder, type ScheduleForm } from '@/lib/schedule-form';

interface WorkCenter extends FormWorkCenter {
  capacity: number;
  allocated: number;
  utilization: number;
  availableCapacity: number;
}

/** The hours each work centre has in the schedule, and what its orders take of them. */
const centerLoads = (centers: FormWorkCenter[], form: ScheduleForm | null): WorkCenter[] => {
  if (!form) return [];
  const days = daysOf(form.startDate, form.endDate);
  return centers.map((c) => {
    const capacity = c.hoursPerDay * days;
    const allocated = form.workOrders.filter((w) => w.workCenter === c.name).reduce((sum, w) => sum + (Number(w.estimatedHours) || 0), 0);
    return {
      ...c,
      capacity,
      allocated,
      utilization: capacity > 0 ? Math.round((allocated / capacity) * 100) : 0,
      availableCapacity: Math.max(0, capacity - allocated),
    };
  });
};

const ProductionSchedulingEditPage = () => {
  const params = useParams();
  const router = useRouter();
  const scheduleId = params?.id as string;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formMessage, setFormMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [scheduleData, setScheduleData] = useState<ScheduleForm | null>(null);
  const [centers, setCenters] = useState<FormWorkCenter[]>([]);
  const workCenters = useMemo(() => centerLoads(centers, scheduleData), [centers, scheduleData]);
  const [selectedWOs, setSelectedWOs] = useState<string[]>([]);
  const [availableWOs, setAvailableWOs] = useState<FormWorkOrder[]>([]);
  const [showWOSelector, setShowWOSelector] = useState(false);
  const [draggedWO, setDraggedWO] = useState<string | null>(null);
  const [selectedWorkCenter, setSelectedWorkCenter] = useState<string>("all");
  const [conflictDetected, setConflictDetected] = useState(false);
  const [conflicts, setConflicts] = useState<string[]>([]);
  const [schedulingAlgorithm, setSchedulingAlgorithm] = useState("forward");
  const [capacityType, setCapacityType] = useState("finite");
  const [autoScheduling, setAutoScheduling] = useState(false);

  useEffect(() => {
    const fetchScheduleData = async () => {
      setLoading(true);
      setLoadError(null);
      try {
        const loaded = await loadScheduleForm(scheduleId);
        setScheduleData(loaded?.form ?? null);
        if (!loaded) {
          setLoadError("Schedule not found.");
          return;
        }
        setCenters(loaded.centers);
        setAvailableWOs(loaded.available);
        const saved = ALGORITHMS.find((a) => a.label === loaded.form.schedulingMethod);
        if (saved) setSchedulingAlgorithm(saved.value);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Failed to load schedule.");
        setScheduleData(null);
      } finally {
        setLoading(false);
      }
    };

    if (scheduleId) {
      fetchScheduleData();
    }
  }, [scheduleId]);

  // Real-time conflict detection
  useEffect(() => {
    if (scheduleData) {
      detectConflicts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleData, workCenters]);

  const detectConflicts = () => {
    const detectedConflicts: string[] = [];

    // Check resource conflicts
    workCenters.forEach((wc) => {
      if (wc.utilization > 100) {
        detectedConflicts.push(
          `${wc.name} has ${wc.allocated} hours of work and ${wc.capacity} hours of capacity (${wc.utilization}%)`
        );
      }
    });

    // Check dependencies
    scheduleData?.workOrders.forEach((wo) => {
      (wo.dependencies ?? []).forEach((depId) => {
        const depWO = (scheduleData.workOrders ?? []).find((w) => w.id === depId);
        if (depWO && new Date(wo.startDate) < new Date(depWO.endDate)) {
          detectedConflicts.push(
            `${wo.id}: Starts before dependency ${depId} completes`
          );
        }
      });
    });

    setConflicts(detectedConflicts);
    setConflictDetected(detectedConflicts.length > 0);
  };

  const handleSave = async () => {
    if (!scheduleData) return;
    setSaving(true);
    setFormMessage(null);
    try {
      await saveScheduleForm(scheduleData);
      router.push("/production/scheduling");
    } catch (err) {
      setFormMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to save schedule. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handlePublish = async () => {
    if (conflictDetected) {
      setFormMessage({
        type: "error",
        text: "Cannot publish schedule with conflicts. Please resolve conflicts first.",
      });
      return;
    }
    if (!scheduleData) return;
    setSaving(true);
    setFormMessage(null);
    try {
      await saveScheduleForm(scheduleData);
      await publishScheduleForm(scheduleData);
      router.push("/production/scheduling");
    } catch (err) {
      setFormMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to publish schedule. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  };

  /** Puts the work orders of each work centre in the chosen order, one after the other (or all at once with infinite capacity). */
  const handleAutoSchedule = () => {
    if (!scheduleData) return;
    setAutoScheduling(true);
    setFormMessage(null);
    const workOrders = sequenceWorkOrders(scheduleData, schedulingAlgorithm, capacityType === "finite");
    const next = {
      ...scheduleData,
      workOrders,
      schedulingMethod: ALGORITHMS.find((a) => a.value === schedulingAlgorithm)?.label ?? scheduleData.schedulingMethod,
    };
    setScheduleData(next);
    const late = workOrders.filter((w) => w.endDate && scheduleData.endDate && w.endDate.slice(0, 10) > scheduleData.endDate.slice(0, 10));
    setFormMessage(
      late.length
        ? { type: "error", text: `The dates are set, but ${late.length} work order(s) end after the schedule does: ${late.map((w) => w.id).join(", ")}.` }
        : { type: "success", text: "New dates are set for the work orders. Save to keep them." },
    );
    setAutoScheduling(false);
  };

  const handleAddWO = (woId: string) => {
    const wo = availableWOs.find((w) => w.id === woId);
    if (wo && scheduleData) {
      const updatedWO = {
        ...wo,
        workCenter: wo.workCenter || workCenters[0]?.name || "",
        startDate: scheduleData.startDate + "T08:00",
        endDate: scheduleData.startDate + "T16:00",
        estimatedHours: 8,
        status: "scheduled",
      };
      setScheduleData({
        ...scheduleData,
        workOrders: [...scheduleData.workOrders, updatedWO],
      });
      setAvailableWOs(availableWOs.filter((w) => w.id !== woId));
    }
  };

  const handleRemoveWO = (woId: string) => {
    if (scheduleData) {
      const wo = (scheduleData.workOrders ?? []).find((w) => w.id === woId);
      if (wo) {
        setScheduleData({
          ...scheduleData,
          workOrders: (scheduleData.workOrders ?? []).filter((w) => w.id !== woId),
        });
        setAvailableWOs([...availableWOs, { ...wo, status: "released" }]);
      }
    }
  };

  const handleWOUpdate = (woId: string, field: string, value: any) => {
    if (scheduleData) {
      setScheduleData({
        ...scheduleData,
        workOrders: (scheduleData.workOrders ?? []).map((wo) =>
          wo.id === woId ? { ...wo, [field]: value } : wo
        ),
      });
    }
  };

  const handleDragStart = (woId: string) => {
    setDraggedWO(woId);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (workCenter: string) => {
    if (draggedWO && scheduleData) {
      handleWOUpdate(draggedWO, "workCenter", workCenter);
      setDraggedWO(null);
    }
  };

  const handleConstraintToggle = (constraintId: string) => {
    if (scheduleData) {
      setScheduleData({
        ...scheduleData,
        constraints: (scheduleData.constraints ?? []).map((c) =>
          c.id === constraintId ? { ...c, enabled: !c.enabled } : c
        ),
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center gap-2">
          <RefreshCw className="w-5 h-5 text-blue-600 animate-spin" />
          <p className="text-gray-600">Loading schedule...</p>
        </div>
      </div>
    );
  }

  if (!scheduleData) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="flex flex-col items-center text-center">
          <AlertTriangle className="w-5 h-5 text-red-500 mb-2" />
          <p className="text-xl text-gray-800">{loadError || "Schedule not found"}</p>
          <Button
            onClick={() => router.push("/production/scheduling")}
            className="mt-3"
          >
            Back to Schedules
          </Button>
        </div>
      </div>
    );
  }

  const closed = scheduleData.kind === "schedule" && /^(completed|cancelled)$/i.test(scheduleData.status);
  const canPublish = scheduleData.status === (scheduleData.kind === "schedule" ? "draft" : "scheduled");

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      {/* Header */}
      <div className="bg-white rounded-lg p-3 mb-2">
        <div className="flex justify-between items-start mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-800 mb-2">
              Edit Schedule - {scheduleData.scheduleId}
            </h1>
            <div className="flex items-center gap-3 text-gray-600">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                <span>{scheduleData.period}</span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4" />
                <span>
                  {scheduleData.startDate} to {scheduleData.endDate}
                </span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => router.back()}
            >
              <X />
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || closed}
              title={closed ? `A ${scheduleData.status} schedule cannot be changed` : undefined}
            >
              {saving ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save
            </Button>
            <Button
              onClick={handlePublish}
              disabled={saving || conflictDetected || !canPublish}
              title={canPublish ? undefined : `A ${scheduleData.status.replace(/_/g, ' ')} schedule cannot be published again`}
            >
              <Send />
              Publish
            </Button>
          </div>
        </div>

        {formMessage && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
              formMessage.type === "success"
                ? "border-green-200 bg-green-50 text-green-700"
                : "border-red-200 bg-red-50 text-red-700"
            }`}
          >
            {formMessage.text}
          </div>
        )}

        {/* Conflict Alert */}
        {conflictDetected && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 mt-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5" />
              <div className="flex-1">
                <h3 className="font-semibold text-red-900 mb-2">
                  {conflicts.length} Conflict(s) Detected
                </h3>
                <ul className="space-y-1">
                  {conflicts.map((conflict, idx) => (
                    <li key={idx} className="text-sm text-red-800">
                      • {conflict}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-12 gap-2">
        {/* Left Panel - Scheduling Controls */}
        <div className="col-span-3 space-y-3">
          {/* Date Range */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Date Range
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={scheduleData.startDate}
                  onChange={(e) =>
                    setScheduleData({
                      ...scheduleData,
                      startDate: e.target.value,
                    })
                  }
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  End Date
                </label>
                <input
                  type="date"
                  value={scheduleData.endDate}
                  onChange={(e) =>
                    setScheduleData({
                      ...scheduleData,
                      endDate: e.target.value,
                    })
                  }
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>

          {/* Scheduling Algorithm */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Scheduling Method
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Algorithm
                </label>
                <select
                  value={schedulingAlgorithm}
                  onChange={(e) => setSchedulingAlgorithm(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {ALGORITHMS.map((a) => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Capacity Planning
                </label>
                <select
                  value={capacityType}
                  onChange={(e) => setCapacityType(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="finite">Finite Capacity</option>
                  <option value="infinite">Infinite Capacity</option>
                </select>
              </div>
              <Button
                onClick={handleAutoSchedule}
                disabled={autoScheduling}
                className="w-full"
              >
                {autoScheduling ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Auto-Scheduling...
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4" />
                    Auto-Schedule
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Constraints */}
          {scheduleData.constraints.length > 0 && (
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />
              Constraints
            </h3>
            <div className="space-y-2">
              {(scheduleData.constraints ?? []).map((constraint) => (
                <label
                  key={constraint.id}
                  className="flex items-start gap-2 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={constraint.enabled}
                    onChange={() => handleConstraintToggle(constraint.id)}
                    className="mt-1"
                  />
                  <div>
                    <div className="text-sm font-medium text-gray-900">
                      {constraint.type}
                    </div>
                    <div className="text-xs text-gray-600">
                      {constraint.description}
                    </div>
                  </div>
                </label>
              ))}
            </div>
          </div>
          )}

          {/* Work Center Capacity */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Work Center Capacity
            </h3>
            <div className="space-y-2">
              {workCenters.map((wc) => (
                <div key={wc.id}>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-medium text-gray-700">
                      {wc.name}
                    </span>
                    <span className="text-xs text-gray-600">
                      {wc.utilization}%
                    </span>
                  </div>
                  <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${
                        wc.utilization >= 90
                          ? "bg-red-500"
                          : wc.utilization >= 80
                          ? "bg-yellow-500"
                          : "bg-green-500"
                      }`}
                      style={{ width: `${Math.min(wc.utilization, 100)}%` }}
                    />
                  </div>
                  <div className="text-xs text-gray-600 mt-1">
                    {wc.allocated}/{wc.capacity}h ({wc.availableCapacity}h
                    available)
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Middle Panel - Work Orders */}
        <div className="col-span-6 space-y-2">
          {/* Add Work Orders */}
          <div className="bg-white rounded-lg p-3">
            <div className="flex justify-between items-center mb-2">
              <h3 className="font-semibold text-gray-800 flex items-center gap-2">
                Scheduled Work Orders ({(scheduleData.workOrders ?? []).length})
              </h3>
              <Button
                size="sm"
                onClick={() => setShowWOSelector(!showWOSelector)}
              >
                <Plus />
                Add Work Orders
              </Button>
            </div>

            {/* Available Work Orders Selector */}
            {showWOSelector && (
              <div className="mb-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <h4 className="font-medium text-blue-900 mb-2">
                  Available Work Orders
                </h4>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {availableWOs.map((wo) => (
                    <div
                      key={wo.id}
                      className="flex justify-between items-center p-3 bg-white rounded-lg"
                    >
                      <div>
                        <div className="font-medium text-sm text-gray-900">
                          {wo.id} - {wo.product}
                        </div>
                        <div className="text-xs text-gray-600">
                          Qty: {wo.quantity} | Est: {wo.estimatedHours}h | P
                          {wo.priority}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        onClick={() => handleAddWO(wo.id)}
                      >
                        Add
                      </Button>
                    </div>
                  ))}
                  {availableWOs.length === 0 && (
                    <p className="text-sm text-gray-600 text-center py-3">
                      No available work orders
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Work Orders Table */}
            <div className="space-y-2">
              {(scheduleData.workOrders ?? []).map((wo) => (
                <div
                  key={wo.id}
                  draggable
                  onDragStart={() => handleDragStart(wo.id)}
                  className="border border-gray-300 rounded-lg p-3 bg-white cursor-move"
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-start gap-3">
                      <GripVertical className="w-4 h-4 text-gray-400 mt-1" />
                      <div>
                        <div className="flex items-center gap-2 mb-1">
                          <h4 className="font-semibold text-gray-900">
                            {wo.id}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded text-xs font-medium ${
                              wo.priority === 1
                                ? "bg-red-100 text-red-800"
                                : wo.priority === 2
                                ? "bg-orange-100 text-orange-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            P{wo.priority}
                          </span>
                        </div>
                        <div className="text-sm text-gray-700">
                          {wo.product} ({wo.productCode})
                        </div>
                        <div className="text-xs text-gray-600">
                          Qty: {wo.quantity} | Est: {wo.estimatedHours}h | Setup:{" "}
                          {wo.setupTime}h
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => handleRemoveWO(wo.id)}
                      className="text-red-600 hover:text-red-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Work Center
                      </label>
                      <select
                        value={wo.workCenter}
                        onChange={(e) =>
                          handleWOUpdate(wo.id, "workCenter", e.target.value)
                        }
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="">Select...</option>
                        {workCenters.map((wc) => (
                          <option key={wc.id} value={wc.name}>
                            {wc.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Shift
                      </label>
                      <ListSelect list="production_quality_shift" keepEmpty
                        value={wo.shift}
                        onChange={(e) =>
                          handleWOUpdate(wo.id, "shift", e.target.value)
                        }
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="">Select...</option>
                      </ListSelect>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Operators
                      </label>
                      <input
                        type="number"
                        value={wo.operators}
                        onChange={(e) =>
                          handleWOUpdate(
                            wo.id,
                            "operators",
                            parseInt(e.target.value)
                          )
                        }
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                        min="1"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 mt-3">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        Start Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        value={wo.startDate}
                        onChange={(e) =>
                          handleWOUpdate(wo.id, "startDate", e.target.value)
                        }
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 mb-1">
                        End Date & Time
                      </label>
                      <input
                        type="datetime-local"
                        value={wo.endDate}
                        onChange={(e) =>
                          handleWOUpdate(wo.id, "endDate", e.target.value)
                        }
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  {(wo.dependencies ?? []).length > 0 && (
                    <div className="mt-3 p-2 bg-gray-50 rounded text-xs">
                      <span className="font-medium text-gray-700">
                        Dependencies:
                      </span>{" "}
                      <span className="text-gray-600">
                        {(wo.dependencies ?? []).join(", ")}
                      </span>
                    </div>
                  )}
                </div>
              ))}

              {(scheduleData.workOrders ?? []).length === 0 && (
                <div className="text-center py-6 text-gray-500">
                  <Package className="w-5 h-5 mb-3 opacity-50" />
                  <p>No work orders scheduled</p>
                  <p className="text-sm">Click "Add Work Orders" to begin</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Panel - Visual Schedule & Material Check */}
        <div className="col-span-3 space-y-2">
          {/* Visual Timeline */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Schedule Timeline
            </h3>
            <div className="space-y-2">
              {workCenters.map((wc) => (
                <div
                  key={wc.id}
                  onDragOver={handleDragOver}
                  onDrop={() => handleDrop(wc.name)}
                  className="border border-gray-300 rounded-lg p-3 bg-gray-50 min-h-[60px]"
                >
                  <div className="font-medium text-sm text-gray-900 mb-2">
                    {wc.name}
                  </div>
                  <div className="space-y-1">
                    {scheduleData.workOrders
                      .filter((wo) => wo.workCenter === wc.name)
                      .map((wo) => (
                        <div
                          key={wo.id}
                          className="bg-blue-500 text-white text-xs px-2 py-1 rounded"
                        >
                          {[wo.id, wo.shift].filter(Boolean).join(' - ')}
                        </div>
                      ))}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-xs text-gray-600 mt-3">
              Drag and drop work orders to assign work centers
            </p>
          </div>

          {/* Materials */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Materials
            </h3>
            <div className="space-y-2">
              {(scheduleData.workOrders ?? []).map((wo) => (
                <div
                  key={wo.id}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded"
                >
                  <span className="text-sm text-gray-900">{wo.id}</span>
                  <span className={`text-xs font-medium ${wo.materialsIssued ? "text-green-700" : "text-gray-600"}`}>
                    {wo.materialsIssued ? "Issued" : "Not issued yet"}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Statistics */}
          <div className="bg-white rounded-lg p-3">
            <h3 className="font-semibold text-gray-800 mb-2 flex items-center gap-2">
              Schedule Statistics
            </h3>
            <div className="space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-700">Total WOs:</span>
                <span className="font-semibold text-gray-900">
                  {(scheduleData.workOrders ?? []).length}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-700">Total Hours:</span>
                <span className="font-semibold text-gray-900">
                  {(scheduleData.workOrders ?? []).reduce(
                    (sum, wo) => sum + wo.estimatedHours,
                    0
                  )}
                  h
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-700">Avg Utilization:</span>
                <span className="font-semibold text-gray-900">
                  {Math.round(
                    workCenters.reduce(
                      (sum, wc) => sum + wc.utilization,
                      0
                    ) / (workCenters.length || 1)
                  )}
                  %
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-gray-700">Materials not issued:</span>
                <span className="font-semibold text-gray-900">
                  {(scheduleData.workOrders ?? []).filter((wo) => !wo.materialsIssued).length}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProductionSchedulingEditPage;
