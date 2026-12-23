'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { Plus, Trash2, CheckCircle2, AlertCircle } from 'lucide-react';

interface Shift {
    shiftName: string;
    startTime: string;
    endTime: string;
    isActive: boolean;
    numberOfOperators: number;
}

interface ShiftManagerProps {
    initialShifts?: Shift[];
    onSave: (shifts: Shift[]) => Promise<void>;
}

export const ShiftManager: React.FC<ShiftManagerProps> = ({ initialShifts = [], onSave }) => {
    const [shifts, setShifts] = useState<Shift[]>(
        initialShifts.length > 0
            ? initialShifts
            : [
                { shiftName: 'Day Shift', startTime: '08:00', endTime: '16:00', isActive: true, numberOfOperators: 2 },
                { shiftName: 'Night Shift', startTime: '16:00', endTime: '00:00', isActive: false, numberOfOperators: 2 },
            ]
    );
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const addShift = () => {
        setShifts([
            ...shifts,
            { shiftName: `Shift ${shifts.length + 1}`, startTime: '00:00', endTime: '08:00', isActive: true, numberOfOperators: 1 },
        ]);
    };

    const removeShift = (index: number) => {
        setShifts(shifts.filter((_, i) => i !== index));
    };

    const updateShift = (index: number, field: keyof Shift, value: any) => {
        const newShifts = [...shifts];
        newShifts[index] = { ...newShifts[index], [field]: value };
        setShifts(newShifts);
    };

    const handleSave = async () => {
        setLoading(true);
        setMessage(null);
        try {
            await onSave(shifts);
            setMessage({ type: 'success', text: 'Shifts updated successfully' });
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to update shifts' });
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
                <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    Shift Planning
                </h3>
                <Button
                    variant="outline"
                    size="sm"
                    onClick={addShift}
                >
                    <Plus />
                    Add Shift
                </Button>
            </div>

            <div className="space-y-3">
                {shifts.map((shift, index) => (
                    <div key={index} className="p-3 border rounded-lg bg-gray-50 flex flex-wrap items-center gap-3">
                        <div className="flex-1 min-w-[150px]">
                            <label className="block text-xs text-gray-500 font-semibold mb-1">Shift Name</label>
                            <input
                                type="text"
                                value={shift.shiftName}
                                onChange={(e) => updateShift(index, 'shiftName', e.target.value)}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <div className="w-[100px]">
                            <label className="block text-xs text-gray-500 font-semibold mb-1">Start Time</label>
                            <input
                                type="time"
                                value={shift.startTime}
                                onChange={(e) => updateShift(index, 'startTime', e.target.value)}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <div className="w-[100px]">
                            <label className="block text-xs text-gray-500 font-semibold mb-1">End Time</label>
                            <input
                                type="time"
                                value={shift.endTime}
                                onChange={(e) => updateShift(index, 'endTime', e.target.value)}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <div className="w-[80px]">
                            <label className="block text-xs text-gray-500 font-semibold mb-1">Operators</label>
                            <input
                                type="number"
                                value={shift.numberOfOperators}
                                onChange={(e) => updateShift(index, 'numberOfOperators', parseInt(e.target.value))}
                                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                            />
                        </div>
                        <div className="flex items-center gap-2 pt-3">
                            <input
                                type="checkbox"
                                checked={shift.isActive}
                                onChange={(e) => updateShift(index, 'isActive', e.target.checked)}
                                className="w-4 h-4 text-blue-600 border-gray-300 rounded"
                            />
                            <span className="text-sm font-medium text-gray-700">Active</span>
                        </div>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeShift(index)}
                            className="text-red-700 mt-3"
                        >
                            <Trash2 />
                        </Button>
                    </div>
                ))}
            </div>

            <div className="mt-3 flex items-center justify-between border-t pt-3">
                <div className="flex items-center gap-2">
                    {message && (
                        <div className={`flex items-center gap-2 text-sm font-medium ${message.type === 'success' ? 'text-green-600' : 'text-red-600'}`}>
                            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                            {message.text}
                        </div>
                    )}
                </div>
                <Button
                    onClick={handleSave}
                    disabled={loading}
                >
                    {loading ? 'Saving...' : 'Save Configuration'}
                </Button>
            </div>
        </div>
    );
};
