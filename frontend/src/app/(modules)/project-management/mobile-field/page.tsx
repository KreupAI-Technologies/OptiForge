'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { MapPin, Camera, Clock, Wifi, WifiOff, Navigation, Image as ImageIcon, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { projectManagementService, FieldScheduleItem, FieldAttendance } from '@/services/ProjectManagementService';

export default function MobileFieldViewPage() {
  const { toast } = useToast();
  const [attendance, setAttendance] = useState<FieldAttendance | null>(null);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const [siteProjectId, setSiteProjectId] = useState('');
  const [workSummary, setWorkSummary] = useState('');
  const [schedule, setSchedule] = useState<FieldScheduleItem[]>([]);
  const isCheckedIn = !!attendance?.openVisit;
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [watchId, setWatchId] = useState<number | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    loadSchedule();
    loadAttendance();

    // Offline Mode Detection
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  const loadAttendance = async () => {
    try {
      setAttendance(await projectManagementService.getFieldAttendance());
      setAttendanceError(null);
    } catch (error: any) {
      setAttendanceError(error?.message || 'Attendance is not available for your account.');
    }
  };

  const loadSchedule = async () => {
    try {
      const data = await projectManagementService.getSchedule();
      setSchedule(data);
      if (data.length === 1) setSiteProjectId(data[0].projectId);
    } catch (error) {
      console.error("Failed to load schedule", error);
      // Don't show error toast on initial load if offline, just show cached/empty
    } finally {
      setLoading(false);
    }
  };

  const handleCheckIn = async () => {
    if (!isOnline) {
      toast({
        variant: "destructive",
        title: "Offline",
        description: "Cannot check in while offline.",
      });
      return;
    }
    if (!siteProjectId) {
      toast({ variant: "destructive", title: "Choose a site", description: "Pick the project you are at." });
      return;
    }
    try {
      setAttendance(await projectManagementService.checkIn({ projectId: siteProjectId, location: location ?? undefined }));
      toast({
        title: "Checked In",
        description: "Your site check-in is on today's attendance.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.message || "Failed to check in.",
      });
    }
  };

  const handleCheckOut = async () => {
    if (!isOnline) {
      toast({
        variant: "destructive",
        title: "Offline",
        description: "Cannot check out while offline.",
      });
      return;
    }
    try {
      setAttendance(await projectManagementService.checkOut({ location: location ?? undefined, workSummary }));
      setWorkSummary('');
      toast({
        title: "Checked Out",
        description: "You have successfully checked out.",
      });
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Error",
        description: error?.message || "Failed to check out.",
      });
    }
  };

  const toggleLocationTracking = () => {
    if (watchId !== null) {
      navigator.geolocation.clearWatch(watchId);
      setWatchId(null);
      setLocation(null);
      toast({ title: "GPS", description: "Location tracking stopped." });
    } else {
      if ('geolocation' in navigator) {
        const id = navigator.geolocation.watchPosition(
          (position) => {
            setLocation({
              lat: position.coords.latitude,
              lng: position.coords.longitude
            });
          },
          (error) => {
            toast({ variant: "destructive", title: "GPS Error", description: error.message });
          },
          { enableHighAccuracy: true }
        );
        setWatchId(id);
        toast({ title: "GPS", description: "Location tracking started." });
      } else {
        toast({ variant: "destructive", title: "GPS Error", description: "Geolocation not supported." });
      }
    }
  };

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const clearPhoto = () => {
    setPhotoPreview(null);
    setPhotoFile(null);
  };

  const handleUploadPhoto = async () => {
    if (!photoFile) return;
    if (!isOnline) {
      toast({ variant: "destructive", title: "Offline", description: "Cannot upload while offline." });
      return;
    }
    // The site checked in to, else the one picked.
    const projectId = attendance?.openVisit?.projectId || siteProjectId;
    if (!projectId) {
      toast({ variant: "destructive", title: "Choose a site", description: "Check in or pick the project first." });
      return;
    }
    setUploadingPhoto(true);
    try {
      await projectManagementService.uploadSitePhoto(
        projectId,
        photoFile,
        location ? `Site photo @ ${Number(location.lat ?? 0).toFixed(5)}, ${Number(location.lng ?? 0).toFixed(5)}` : 'Site photo',
      );
      toast({ title: "Photo Uploaded", description: "Site photo uploaded successfully." });
      setPhotoPreview(null);
      setPhotoFile(null);
    } catch (error) {
      toast({ variant: "destructive", title: "Upload failed", description: error instanceof Error ? error.message : "Could not upload the photo." });
    } finally {
      setUploadingPhoto(false);
    }
  };

  return (
    <div className="w-full py-2 space-y-3 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold">Field View</h1>
        {!isOnline && (
          <Badge variant="destructive" className="flex items-center gap-1">
            <WifiOff className="h-3 w-3" /> Offline
          </Badge>
        )}
        {isOnline && (
          <Badge variant="outline" className="flex items-center gap-1 text-green-600 border-green-200 bg-green-50">
            <Wifi className="h-3 w-3" /> Online
          </Badge>
        )}
      </div>

      {/* GPS Tracking */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MapPin className="h-5 w-5" />
            GPS Tracking
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Current Location</p>
              {location ? (
                <p className="font-mono text-sm">
                  {Number(location.lat ?? 0).toFixed(6)}, {Number(location.lng ?? 0).toFixed(6)}
                </p>
              ) : (
                <p className="text-sm text-gray-500">Not tracking</p>
              )}
            </div>
            <Button
              variant={watchId !== null ? "destructive" : "outline"}
              onClick={toggleLocationTracking}
              className="flex items-center gap-2"
            >
              <Navigation className={`h-4 w-4 ${watchId !== null ? "animate-pulse" : ""}`} />
              {watchId !== null ? "Stop Tracking" : "Start Tracking"}
            </Button>
          </div>
          {location && (
            <div className="mt-4 h-32 bg-gray-100 rounded-lg flex items-center justify-center border border-gray-200">
              <p className="text-xs text-gray-500">Map View Placeholder (Integration Required)</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Check-in/Out Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Attendance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {attendanceError && <p className="text-sm text-red-600">{attendanceError}</p>}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-muted-foreground">Status</p>
              <Badge variant={isCheckedIn ? 'default' : 'secondary'}>
                {isCheckedIn ? `Checked in at ${attendance?.openVisit?.projectName} (${attendance?.openVisit?.checkIn})` : 'Not Checked In'}
              </Badge>
              {attendance?.checkInTime && (
                <p className="text-xs text-muted-foreground mt-1">
                  Today: in {attendance.checkInTime}{attendance.checkOutTime ? `, out ${attendance.checkOutTime}` : ''}
                  {attendance.workingHours ? ` (${attendance.workingHours} h)` : ''}
                </p>
              )}
            </div>
            {!isCheckedIn ? (
              <Button onClick={handleCheckIn} disabled={!isOnline || !!attendanceError}>Check In</Button>
            ) : (
              <Button className="bg-red-500 hover:bg-red-600 text-white" onClick={handleCheckOut} disabled={!isOnline}>Check Out</Button>
            )}
          </div>
          {!isCheckedIn ? (
            <select
              aria-label="Site"
              className="w-full border rounded-md h-9 px-2 text-sm"
              value={siteProjectId}
              onChange={(e) => setSiteProjectId(e.target.value)}
            >
              <option value="">Choose the site you are at…</option>
              {schedule.map((item) => (
                <option key={item.id} value={item.projectId}>{item.project}</option>
              ))}
            </select>
          ) : (
            <textarea
              aria-label="Work summary"
              className="w-full border rounded-md p-2 text-sm"
              rows={2}
              placeholder="What was done on site (optional)"
              value={workSummary}
              onChange={(e) => setWorkSummary(e.target.value)}
            />
          )}
        </CardContent>
      </Card>

      {/* Today's Schedule */}
      <Card>
        <CardHeader>
          <CardTitle>My Projects</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-center text-muted-foreground">Loading schedule...</p>
          ) : (
            <div className="space-y-3">
              {schedule.length === 0 && (
                <p className="text-sm text-muted-foreground">You are not on any open project team.</p>
              )}
              {schedule.map((item) => (
                <div key={item.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium">{item.project}</p>
                    <p className="text-sm text-muted-foreground flex items-center gap-1">
                      <MapPin className="h-3 w-3" />
                      {item.location}
                    </p>
                    <p className="text-sm text-muted-foreground">{item.time}{item.role ? ` · ${item.role}` : ''}</p>
                  </div>
                  <Badge variant="outline">{item.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Photo Upload */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Camera className="h-5 w-5" />
            Upload Site Photo
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!photoPreview ? (
            <div className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:bg-gray-50 transition-colors relative">
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                onChange={handlePhotoSelect}
              />
              <Camera className="h-12 w-12 text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-1">Tap to take a photo</p>
              <p className="text-xs text-muted-foreground">or select from gallery</p>
            </div>
          ) : (
            <div className="relative rounded-lg overflow-hidden border border-gray-200">
              <img src={photoPreview} alt="Site preview" className="w-full h-64 object-cover" />
              <Button
                variant="destructive"
                size="icon"
                className="absolute top-2 right-2 rounded-full"
                onClick={clearPhoto}
              >
                <X className="h-4 w-4" />
              </Button>
              <div className="absolute bottom-0 left-0 right-0 p-3 bg-gradient-to-t from-black/50 to-transparent">
                <Button className="w-full bg-white text-black hover:bg-gray-100" onClick={handleUploadPhoto} disabled={uploadingPhoto}>
                  {uploadingPhoto ? 'Uploading…' : 'Upload Photo'}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
