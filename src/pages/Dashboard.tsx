import { useState, useEffect, useCallback } from 'react';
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
    Play,
    Square,
    LogOut,
    RefreshCw,
    Plus,
    Trash2,
    Settings,
    Key,
    MessageSquare,
    Wifi,
    WifiOff,
    Loader2,
    QrCode
} from 'lucide-react';
import { toast } from 'sonner';

const API_BASE = '/api';

type WhatsAppStatus = 'stopped' | 'connecting' | 'connected' | 'qr';

interface ApiKey {
    id: number;
    key: string;
    createdAt: string;
}

function Dashboard() {
    const [status, setStatus] = useState<WhatsAppStatus>('stopped');
    const [qrCode, setQrCode] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
    const [newApiKey, setNewApiKey] = useState('');
    const [instruction, setInstruction] = useState('');
    const [groupResponse, setGroupResponse] = useState(false);

    // Fetch status
    const fetchStatus = useCallback(async () => {
        try {
            const res = await fetch(`${API_BASE}/whatsapp/status`);
            const data = await res.json();
            setStatus(data.status);

            if (data.hasQR) {
                fetchQR();
            } else {
                setQrCode(null);
            }
        } catch (error) {
            console.error('Error fetching status:', error);
        }
    }, []);

    // Fetch QR
    const fetchQR = async () => {
        try {
            const res = await fetch(`${API_BASE}/whatsapp/qr`);
            if (res.ok) {
                const data = await res.json();
                setQrCode(data.qr);
            }
        } catch (error) {
            console.error('Error fetching QR:', error);
        }
    };

    // Fetch API keys
    const fetchApiKeys = async () => {
        try {
            const res = await fetch(`${API_BASE}/keys`);
            const data = await res.json();
            setApiKeys(data);
        } catch (error) {
            console.error('Error fetching API keys:', error);
        }
    };

    // Fetch configs
    const fetchConfigs = async () => {
        try {
            const res = await fetch(`${API_BASE}/configs`);
            const data = await res.json();
            const instructionConfig = data.find((c: any) => c.key === 'instruction');
            const groupConfig = data.find((c: any) => c.key === 'group_response');

            if (instructionConfig) setInstruction(instructionConfig.value);
            if (groupConfig) setGroupResponse(groupConfig.value === 'true');
        } catch (error) {
            console.error('Error fetching configs:', error);
        }
    };

    // Initial fetch
    useEffect(() => {
        fetchStatus();
        fetchApiKeys();
        fetchConfigs();

        // Poll status every 3 seconds
        const interval = setInterval(fetchStatus, 3000);
        return () => clearInterval(interval);
    }, [fetchStatus]);

    // Actions
    const handleStart = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/whatsapp/start`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                toast.success('WhatsApp service started');
                fetchStatus();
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
                fetchStatus();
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
        if (!confirm('Are you sure you want to logout? This will delete the session.')) return;

        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/whatsapp/logout`, { method: 'POST' });
            const data = await res.json();
            if (data.success) {
                toast.success('Logged out successfully');
                fetchStatus();
            } else {
                toast.error(data.error || 'Failed to logout');
            }
        } catch (error) {
            toast.error('Error logging out');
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
        if (!confirm('Are you sure you want to delete this API key?')) return;

        try {
            const res = await fetch(`${API_BASE}/keys/${id}`, { method: 'DELETE' });
            const data = await res.json();
            if (data.success) {
                toast.success('API key deleted');
                fetchApiKeys();
            } else {
                toast.error(data.error || 'Failed to delete API key');
            }
        } catch (error) {
            toast.error('Error deleting API key');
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

    const getStatusBadge = () => {
        switch (status) {
            case 'connected':
                return <Badge className="bg-green-500 hover:bg-green-600"><Wifi className="w-3 h-3 mr-1" /> Connected</Badge>;
            case 'connecting':
                return <Badge className="bg-yellow-500 hover:bg-yellow-600"><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Connecting</Badge>;
            case 'qr':
                return <Badge className="bg-blue-500 hover:bg-blue-600"><QrCode className="w-3 h-3 mr-1" /> Waiting for QR Scan</Badge>;
            default:
                return <Badge variant="secondary"><WifiOff className="w-3 h-3 mr-1" /> Stopped</Badge>;
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
            <div className="container mx-auto p-6 max-w-4xl">
                <div className="mb-8">
                    <h1 className="text-3xl font-bold text-white mb-2 flex items-center gap-3">
                        <MessageSquare className="w-8 h-8 text-green-500" />
                        WhatsApp Bot Admin
                    </h1>
                    <p className="text-slate-400">Manage your WhatsApp AI chatbot</p>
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
                            <Settings className="w-4 h-4 mr-2" /> Settings
                        </TabsTrigger>
                    </TabsList>

                    {/* Dashboard Tab */}
                    <TabsContent value="dashboard" className="space-y-6">
                        <Card className="bg-slate-800/50 border-slate-700">
                            <CardHeader>
                                <CardTitle className="text-white flex items-center justify-between">
                                    WhatsApp Status
                                    {getStatusBadge()}
                                </CardTitle>
                                <CardDescription>Control your WhatsApp bot connection</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* QR Code Display */}
                                {qrCode && status === 'qr' && (
                                    <div className="flex flex-col items-center p-6 bg-white rounded-lg">
                                        <img src={qrCode} alt="WhatsApp QR Code" className="w-64 h-64" />
                                        <p className="mt-4 text-slate-600 text-sm">Scan this QR code with WhatsApp</p>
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
                                        Start
                                    </Button>
                                    <Button
                                        onClick={handleStop}
                                        disabled={loading || status === 'stopped'}
                                        variant="secondary"
                                    >
                                        <Square className="w-4 h-4 mr-2" />
                                        Stop
                                    </Button>
                                    <Button
                                        onClick={handleLogout}
                                        disabled={loading}
                                        variant="destructive"
                                    >
                                        <LogOut className="w-4 h-4 mr-2" />
                                        Logout
                                    </Button>
                                    <Button
                                        onClick={fetchStatus}
                                        variant="outline"
                                        size="icon"
                                    >
                                        <RefreshCw className="w-4 h-4" />
                                    </Button>
                                </div>

                                {/* Status Info */}
                                <div className="p-4 rounded-lg bg-slate-900/50 text-slate-300 text-sm">
                                    {status === 'stopped' && "Bot is not running. Click 'Start' to begin."}
                                    {status === 'connecting' && "Connecting to WhatsApp..."}
                                    {status === 'qr' && "Scan the QR code above with your WhatsApp app."}
                                    {status === 'connected' && "Bot is running and ready to respond to messages."}
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>

                    {/* API Keys Tab */}
                    <TabsContent value="apikeys" className="space-y-6">
                        <Card className="bg-slate-800/50 border-slate-700">
                            <CardHeader>
                                <CardTitle className="text-white">Gemini API Keys</CardTitle>
                                <CardDescription>Manage your Google Gemini API keys</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {/* Add new key */}
                                <div className="flex gap-2">
                                    <Input
                                        placeholder="Enter Gemini API key..."
                                        value={newApiKey}
                                        onChange={(e) => setNewApiKey(e.target.value)}
                                        className="bg-slate-900/50 border-slate-600 text-white"
                                    />
                                    <Button onClick={handleAddApiKey} className="bg-green-600 hover:bg-green-700">
                                        <Plus className="w-4 h-4 mr-2" /> Add
                                    </Button>
                                </div>

                                <Separator className="bg-slate-700" />

                                {/* List keys */}
                                {apiKeys.length === 0 ? (
                                    <p className="text-slate-400 text-center py-4">No API keys added yet</p>
                                ) : (
                                    <div className="space-y-2">
                                        {apiKeys.map((apiKey) => (
                                            <div
                                                key={apiKey.id}
                                                className="flex items-center justify-between p-3 rounded-lg bg-slate-900/50"
                                            >
                                                <code className="text-green-400">{apiKey.key}</code>
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    onClick={() => handleDeleteApiKey(apiKey.id)}
                                                    className="text-red-400 hover:text-red-300 hover:bg-red-900/20"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </Button>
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
                                <CardTitle className="text-white">Bot Settings</CardTitle>
                                <CardDescription>Configure your AI bot behavior</CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-6">
                                {/* System Instruction */}
                                <div className="space-y-2">
                                    <Label className="text-white">System Instruction</Label>
                                    <Textarea
                                        placeholder="Enter system instruction for the AI..."
                                        value={instruction}
                                        onChange={(e) => setInstruction(e.target.value)}
                                        className="bg-slate-900/50 border-slate-600 text-white min-h-[150px]"
                                    />
                                    <Button onClick={handleSaveInstruction} className="bg-green-600 hover:bg-green-700">
                                        Save Instruction
                                    </Button>
                                </div>

                                <Separator className="bg-slate-700" />

                                {/* Group Response */}
                                <div className="flex items-center justify-between">
                                    <div className="space-y-0.5">
                                        <Label className="text-white">Group Response</Label>
                                        <p className="text-sm text-slate-400">Enable bot to respond in group chats</p>
                                    </div>
                                    <Switch
                                        checked={groupResponse}
                                        onCheckedChange={handleToggleGroupResponse}
                                    />
                                </div>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
}

export default Dashboard;
