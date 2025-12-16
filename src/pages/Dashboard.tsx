import { useState, useEffect, useCallback } from 'react';
import { io } from 'socket.io-client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Play,
    Square,
    LogOut,
    Plus,
    Trash2,
    Settings,
    Key,
    MessageSquare,
    Wifi,
    WifiOff,
    Loader2,
    QrCode,
    User,
    Pencil
} from 'lucide-react';
import { toast } from 'sonner';

const API_BASE = '/api';

type WhatsAppStatus = 'stopped' | 'connecting' | 'connected' | 'qr';

interface ApiKey {
    id: number;
    key: string;
    createdAt: string;
}

interface DashboardProps {
    user: { id: number; username: string };
    onLogout: () => void;
}

function Dashboard({ user, onLogout }: DashboardProps) {
    const [status, setStatus] = useState<WhatsAppStatus>('stopped');
    const [qrCode, setQrCode] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const [newApiKey, setNewApiKey] = useState('');
    const [instruction, setInstruction] = useState('');
    const [groupResponse, setGroupResponse] = useState(false);

    // Profile dialog state
    const [profileOpen, setProfileOpen] = useState(false);
    const [profileUsername, setProfileUsername] = useState('');
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [profileLoading, setProfileLoading] = useState(false);

    // Confirmation popover states
    const [logoutPopoverOpen, setLogoutPopoverOpen] = useState(false);
    const [deleteKeyId, setDeleteKeyId] = useState<number | null>(null);

    // Socket.IO connection
    useEffect(() => {
        const newSocket = io();

        newSocket.on('connect', () => {
            console.log('Socket.IO connected');
        });

        newSocket.on('whatsapp:status', (newStatus: WhatsAppStatus) => {
            setStatus(newStatus);
            if (newStatus === 'connected') {
                setQrCode(null);
            }
        });

        newSocket.on('whatsapp:qr', (qr: string) => {
            setQrCode(qr);
        });

        return () => {
            newSocket.disconnect();
        };
    }, []);

    // Fetch API keys
    const fetchApiKeys = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/keys`);
            if (res.ok) {
                const data = await res.json();
                setApiKeys(data);
            }
        } catch (error) {
            console.error('Error fetching API keys:', error);
        }
    }, []);

    // Fetch configs
    const fetchConfigs = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/configs`);
            if (res.ok) {
                const data = await res.json();
                const instructionConfig = data.find((c: any) => c.key === 'instruction');
                const groupConfig = data.find((c: any) => c.key === 'group_response');

                if (instructionConfig) setInstruction(instructionConfig.value);
                if (groupConfig) setGroupResponse(groupConfig.value === 'true');
            }
        } catch (error) {
            console.error('Error fetching configs:', error);
        }
    }, []);

    // Initial fetch
    useEffect(() => {
        fetchApiKeys();
        fetchConfigs();
    }, [fetchApiKeys, fetchConfigs]);

    // Actions
    const handleStart = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/whatsapp/start`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                toast.success('WhatsApp service started');
            } else {
                toast.error(data.error || 'Failed to start');
            }
        } catch (error) {
            toast.error('Error starting WhatsApp');
        } finally {
            setLoading(false);
        }
    };

    const handleStop = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/whatsapp/stop`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                toast.success('WhatsApp service stopped');
                setQrCode(null);
            } else {
                toast.error(data.error || 'Failed to stop');
            }
        } catch (error) {
            toast.error('Error stopping WhatsApp');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        setLogoutPopoverOpen(false);
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/whatsapp/logout`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                toast.success('WhatsApp berhasil logout');
                setQrCode(null);
            } else {
                toast.error(data.error || 'Gagal logout');
            }
        } catch (error) {
            toast.error('Error saat logout');
        } finally {
            setLoading(false);
        }
    };

    const handleAddApiKey = async () => {
        if (!newApiKey.trim()) {
            toast.error('Please enter an API key');
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/keys`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key: newApiKey })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('API key added');
                setNewApiKey('');
                fetchApiKeys();
            } else {
                toast.error(data.error || 'Failed to add API key');
            }
        } catch (error) {
            toast.error('Error adding API key');
        }
    };

    const handleDeleteApiKey = async (id: number) => {
        setDeleteKeyId(null);
        try {
            const res = await fetch(`${API_BASE}/keys/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                toast.success('API key berhasil dihapus');
                fetchApiKeys();
            } else {
                toast.error(data.error || 'Gagal menghapus API key');
            }
        } catch (error) {
            toast.error('Error saat menghapus API key');
        }
    };

    const handleSaveInstruction = async () => {
        try {
            const res = await fetch(`${API_BASE}/configs/instruction`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ value: instruction })
            });
            const data = await res.json();
            if (data.success) {
                toast.success('Instruction saved');
            } else {
                toast.error(data.error || 'Failed to save instruction');
            }
        } catch (error) {
            toast.error('Error saving instruction');
        }
    };

    const handleToggleGroupResponse = async (checked: boolean) => {
        setGroupResponse(checked);
        try {
            const res = await fetch(`${API_BASE}/configs/group_response`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ value: checked.toString() })
            });
            const data = await res.json();
            if (data.success) {
                toast.success(`Group response ${checked ? 'enabled' : 'disabled'}`);
            } else {
                toast.error(data.error || 'Failed to update setting');
            }
        } catch (error) {
            toast.error('Error updating setting');
        }
    };

    const handleUserLogout = async () => {
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
            onLogout();
        } catch (error) {
            console.error('Logout error:', error);
        }
    };

    const handleOpenProfile = () => {
        setProfileUsername(user.username);
        setCurrentPassword('');
        setNewPassword('');
        setProfileOpen(true);
    };

    const handleUpdateProfile = async () => {
        if (!currentPassword) {
            toast.error('Masukkan password saat ini');
            return;
        }

        setProfileLoading(true);
        try {
            const res = await fetch('/api/auth/profile', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    username: profileUsername,
                    currentPassword,
                    newPassword: newPassword || undefined
                })
            });
            const data = await res.json();

            if (data.success) {
                toast.success('Profile berhasil diperbarui');
                setProfileOpen(false);
                // Refresh user data if username changed
                if (data.user) {
                    window.location.reload();
                }
            } else {
                toast.error(data.error || 'Gagal memperbarui profile');
            }
        } catch (error) {
            toast.error('Error memperbarui profile');
        } finally {
            setProfileLoading(false);
        }
    };

    const getStatusBadge = () => {
        switch (status) {
            case 'connected':
                return <Badge className="bg-green-500 hover:bg-green-600"><Wifi className="w-3 h-3 mr-1" /> Terhubung</Badge>;
            case 'connecting':
                return <Badge className="bg-yellow-500 hover:bg-yellow-600"><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Menghubungkan</Badge>;
            case 'qr':
                return <Badge className="bg-blue-500 hover:bg-blue-600"><QrCode className="w-3 h-3 mr-1" /> Menunggu Scan QR</Badge>;
            default:
                return <Badge variant="secondary"><WifiOff className="w-3 h-3 mr-1" /> Berhenti</Badge>;
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
            <div className="container mx-auto p-6 max-w-4xl">
                {/* Header with user info */}
                <div className="mb-8 flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                            <MessageSquare className="w-8 h-8 text-green-500" />
                            Admin Panel WhatsApp Bot
                        </h1>
                        <p className="text-slate-400">Kelola chatbot AI WhatsApp Anda</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleOpenProfile}
                            className="flex items-center gap-2 text-slate-300 hover:text-white hover:bg-slate-700/50 px-3 py-1.5 rounded-lg transition-colors"
                        >
                            <User className="w-4 h-4" />
                            <span>{user.username}</span>
                            <Pencil className="w-3 h-3 opacity-50" />
                        </button>
                        <Button variant="ghost" size="sm" onClick={handleUserLogout} className="text-slate-400 hover:text-white">
                            <LogOut className="w-4 h-4 mr-1" />
                            Logout
                        </Button>
                    </div>
                </div>

                <Tabs defaultValue="dashboard" className="space-y-6">
                    <TabsList className="grid w-full grid-cols-3 bg-slate-800/50">
                        <TabsTrigger value="dashboard" className="data-[state=active]:bg-green-600">
                            <MessageSquare className="w-4 h-4 mr-2" /> Dashboard
                        </TabsTrigger>
                        <TabsTrigger value="apikeys" className="data-[state=active]:bg-green-600">
                            <Key className="w-4 h-4 mr-2" /> API Keys
                        </TabsTrigger>
                        <TabsTrigger value="settings" className="data-[state=active]:bg-green-600">
                            <Settings className="w-4 h-4 mr-2" /> Pengaturan
                        </TabsTrigger>
                    </TabsList>

                    {/* Dashboard Tab */}
                    <TabsContent value="dashboard" className="space-y-6">
                        <Card className="bg-slate-800/50 border-slate-700">
                            <CardHeader>
                                <CardTitle className="text-white flex items-center justify-between">
                                    Status WhatsApp
                                    {getStatusBadge()}
                                </CardTitle>
                                <CardDescription>Kontrol koneksi bot WhatsApp (update real-time via WebSocket)</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* QR Code Display */}
                                {qrCode && status === 'qr' && (
                                    <div className="flex flex-col items-center p-6 bg-white rounded-lg">
                                        <img src={qrCode} alt="WhatsApp QR Code" className="w-64 h-64" />
                                        <p className="mt-4 text-slate-600 text-sm">Scan kode QR ini dengan WhatsApp Anda</p>
                                    </div>
                                )}

                                {/* Control Buttons */}
                                <div className="flex gap-3 flex-wrap">
                                    <Button
                                        onClick={handleStart}
                                        disabled={loading || status === 'connected' || status === 'connecting' || status === 'qr'}
                                        className="bg-green-600 hover:bg-green-700"
                                    >
                                        {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                                        Mulai
                                    </Button>
                                    <Button
                                        onClick={handleStop}
                                        disabled={loading || status === 'stopped'}
                                        variant="secondary"
                                    >
                                        <Square className="w-4 h-4 mr-2" />
                                        Berhenti
                                    </Button>
                                    <Popover open={logoutPopoverOpen} onOpenChange={setLogoutPopoverOpen}>
                                        <PopoverTrigger asChild>
                                            <Button
                                                disabled={loading}
                                                variant="destructive"
                                            >
                                                <LogOut className="w-4 h-4 mr-2" />
                                                Logout WA
                                            </Button>
                                        </PopoverTrigger>
                                        <PopoverContent className="w-72 bg-slate-800 border-slate-700">
                                            <div className="space-y-3">
                                                <p className="text-sm text-white font-medium">Konfirmasi Logout</p>
                                                <p className="text-sm text-slate-400">Apakah Anda yakin ingin logout WhatsApp? Session akan dihapus.</p>
                                                <div className="flex gap-2 justify-end">
                                                    <Button variant="ghost" size="sm" onClick={() => setLogoutPopoverOpen(false)}>
                                                        Batal
                                                    </Button>
                                                    <Button variant="destructive" size="sm" onClick={handleLogout}>
                                                        Ya, Logout
                                                    </Button>
                                                </div>
                                            </div>
                                        </PopoverContent>
                                    </Popover>
                                </div>

                                {/* Status Info */}
                                <div className="p-4 rounded-lg bg-slate-900/50 text-slate-300 text-sm">
                                    {status === 'stopped' && "Bot tidak berjalan. Klik 'Mulai' untuk memulai."}
                                    {status === 'connecting' && "Menghubungkan ke WhatsApp..."}
                                    {status === 'qr' && "Scan kode QR di atas dengan aplikasi WhatsApp Anda."}
                                    {status === 'connected' && "Bot sedang berjalan dan siap merespons pesan."}
                                </div>

                                <Separator className="bg-slate-700" />

                                {/* Group Response - moved here */}
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <Label className="text-white">Respons Grup</Label>
                                        <p className="text-sm text-slate-400">Aktifkan bot untuk merespons di chat grup</p>
                                    </div>
                                    <Switch
                                        checked={groupResponse}
                                        onCheckedChange={handleToggleGroupResponse}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* API Keys Tab */}
                    <TabsContent value="apikeys" className="space-y-6">
                        <Card className="bg-slate-800/50 border-slate-700">
                            <CardHeader>
                                <CardTitle className="text-white">API Keys Gemini</CardTitle>
                                <CardDescription>Kelola API keys Google Gemini Anda</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {/* Add new key */}
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="Masukkan API key Gemini..."
                                        value={newApiKey}
                                        onChange={(e) => setNewApiKey(e.target.value)}
                                        className="bg-slate-900/50 border-slate-600 text-white"
                                    />
                                    <Button onClick={handleAddApiKey} className="bg-green-600 hover:bg-green-700">
                                        <Plus className="w-4 h-4 mr-2" /> Tambah
                                    </Button>
                                </div>

                                <Separator className="bg-slate-700" />

                                {/* List keys */}
                                {apiKeys.length === 0 ? (
                                    <p className="text-slate-400 text-center py-4">Belum ada API key yang ditambahkan</p>
                                ) : (
                                    <div className="space-y-2">
                                        {apiKeys.map((apiKey) => (
                                            <div
                                                key={apiKey.id}
                                                className="flex items-center justify-between p-3 rounded-lg bg-slate-900/50"
                                            >
                                                <code className="text-green-400">{apiKey.key}</code>
                                                <Popover open={deleteKeyId === apiKey.id} onOpenChange={(open) => setDeleteKeyId(open ? apiKey.id : null)}>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="text-red-400 hover:text-red-300 hover:bg-red-900/20"
                                                        >
                                                            <Trash2 className="w-4 h-4" />
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-72 bg-slate-800 border-slate-700">
                                                        <div className="space-y-3">
                                                            <p className="text-sm text-white font-medium">Hapus API Key</p>
                                                            <p className="text-sm text-slate-400">Apakah Anda yakin ingin menghapus API key ini?</p>
                                                            <div className="flex gap-2 justify-end">
                                                                <Button variant="ghost" size="sm" onClick={() => setDeleteKeyId(null)}>
                                                                    Batal
                                                                </Button>
                                                                <Button variant="destructive" size="sm" onClick={() => handleDeleteApiKey(apiKey.id)}>
                                                                    Ya, Hapus
                                                                </Button>
                                                            </div>
                                                        </div>
                                                    </PopoverContent>
                                                </Popover>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* Settings Tab */}
                    <TabsContent value="settings" className="space-y-6">
                        <Card className="bg-slate-800/50 border-slate-700">
                            <CardHeader>
                                <CardTitle className="text-white">Pengaturan Bot</CardTitle>
                                <CardDescription>Konfigurasi perilaku bot AI Anda</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* System Instruction */}
                                <div className="space-y-2">
                                    <Label className="text-white">Instruksi Sistem</Label>
                                    <Textarea
                                        placeholder="Masukkan instruksi sistem untuk AI..."
                                        value={instruction}
                                        onChange={(e) => setInstruction(e.target.value)}
                                        className="bg-slate-900/50 border-slate-600 text-white min-h-[150px]"
                                    />
                                    <Button onClick={handleSaveInstruction} className="bg-green-600 hover:bg-green-700">
                                        Simpan Instruksi
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>

            {/* Profile Edit Dialog */}
            <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
                <DialogContent className="bg-slate-800 border-slate-700">
                    <DialogHeader>
                        <DialogTitle className="text-white">Edit Profile</DialogTitle>
                        <DialogDescription>Perbarui username atau password Anda</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                        <div className="space-y-2">
                            <Label className="text-white">Username</Label>
                            <Input
                                value={profileUsername}
                                onChange={(e) => setProfileUsername(e.target.value)}
                                className="bg-slate-900/50 border-slate-600 text-white"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-white">Password Saat Ini *</Label>
                            <Input
                                type="password"
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                placeholder="Masukkan password saat ini"
                                className="bg-slate-900/50 border-slate-600 text-white"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-white">Password Baru (kosongkan jika tidak ingin mengubah)</Label>
                            <Input
                                type="password"
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                placeholder="Masukkan password baru"
                                className="bg-slate-900/50 border-slate-600 text-white"
                            />
                        </div>
                        <Button
                            onClick={handleUpdateProfile}
                            disabled={profileLoading}
                            className="w-full bg-green-600 hover:bg-green-700"
                        >
                            {profileLoading ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Menyimpan...
                                </>
                            ) : (
                                'Simpan Perubahan'
                            )}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}

export default Dashboard;
