'use client';

export const dynamic = 'force-dynamic';

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Building2,
  FileCheck,
  Gavel,
  GitBranch,
  AlertTriangle,
  TrendingUp,
  PieChart,
  ArrowRight,
  Users,
  Shield,
  CheckCircle2,
  BarChart3,
  Banknote,
  FileText,
  Send,
  Activity,
  Target,
  Zap,
  Settings,
  Percent,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import Link from 'next/link';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface ProcurementKpis {
    purchaseOrders: number;
    rfqs: number;
    vendors: number;
    totalSpend: number | null;
}

interface FeatureCard {
    id: string;
    title: string;
    description: string;
    icon: React.ReactNode;
    link?: string;
    status?: 'active' | 'beta' | 'coming-soon';
}

export default function AdvancedFeaturesPage() {
    const searchParams = useSearchParams();
    const [activeSection, setActiveSection] = useState<string>('all');
    const [loading, setLoading] = useState(true);
    const [kpis, setKpis] = useState<ProcurementKpis | null>(null);
    const [kpiError, setKpiError] = useState<string | null>(null);

    useEffect(() => {
        // Check for hash in URL and scroll to section
        const hash = window.location.hash.replace('#', '');
        if (hash) {
            setActiveSection(hash);
            setTimeout(() => {
                const element = document.getElementById(hash);
                if (element) {
                    element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
            }, 100);
        }

        let active = true;
        (async () => {
            try {
                const [pos, rfqs, vendors, spend] = await Promise.all([
                    procurementPagesService.getPurchaseOrders().catch(() => []),
                    procurementPagesService.getRfqs().catch(() => []),
                    procurementPagesService.getVendors().catch(() => []),
                    procurementPagesService.getSpendOverview().catch(() => null),
                ]);
                if (!active) return;
                const totalSpend =
                    spend?.totalSpend ?? spend?.total ?? spend?.totalAmount ?? null;
                setKpis({
                    purchaseOrders: Array.isArray(pos) ? pos.length : 0,
                    rfqs: Array.isArray(rfqs) ? rfqs.length : 0,
                    vendors: Array.isArray(vendors) ? vendors.length : 0,
                    totalSpend: typeof totalSpend === 'number' ? totalSpend : null,
                });
            } catch (e: any) {
                if (active) setKpiError(e?.message ?? 'Failed to load procurement metrics');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, []);

    const formatSpend = (v: number | null): string => {
        if (v == null) return '—';
        if (v >= 1_000_000) return `${compactMoney(v)}`;
        if (v >= 1_000) return `${compactMoney(v)}`;
        return `${currencySign()}${v.toLocaleString()}`;
    };

    const portalFeatures: FeatureCard[] = [
        {
            id: 'vendor-self-service',
            title: 'Vendor Self-Service Portal',
            description: 'Enable vendors to manage their profiles, submit quotes, and track orders',
            icon: <Building2 className="h-4 w-4 text-blue-600" />,
            link: '/procurement/supplier-portal',
            status: 'active',
        },
        {
            id: 'quote-submission',
            title: 'Online Quote Submission',
            description: 'Vendors can respond to RFQs directly through the portal',
            icon: <Send className="h-4 w-4 text-green-600" />,
            link: '/procurement/rfq',
            status: 'active',
        },
        {
            id: 'vendor-documents',
            title: 'Document Management',
            description: 'Centralized storage for vendor certifications, contracts, and compliance docs',
            icon: <FileText className="h-4 w-4 text-purple-600" />,
            status: 'active',
        },
    ];

    const contractFeatures: FeatureCard[] = [
        {
            id: 'contract-tracking',
            title: 'Contract Lifecycle Management',
            description: 'Track contracts from creation through expiration with automated alerts',
            icon: <FileCheck className="h-4 w-4 text-indigo-600" />,
            link: '/procurement/contract-management',
            status: 'active',
        },
        {
            id: 'compliance-tracking',
            title: 'Compliance Monitoring',
            description: 'Ensure vendor compliance with contract terms and regulatory requirements',
            icon: <Shield className="h-4 w-4 text-emerald-600" />,
            link: '/procurement/compliance',
            status: 'active',
        },
        {
            id: 'renewal-automation',
            title: 'Automated Renewals',
            description: 'Set up automatic renewal workflows and reminders for key contracts',
            icon: <GitBranch className="h-4 w-4 text-orange-600" />,
            status: 'active',
        },
    ];

    const sourcingFeatures: FeatureCard[] = [
        {
            id: 'rfq-management',
            title: 'RFQ/RFP Management',
            description: 'Create, distribute, and manage requests for quotes and proposals',
            icon: <Gavel className="h-4 w-4 text-blue-600" />,
            link: '/procurement/rfq',
            status: 'active',
        },
        {
            id: 'reverse-auctions',
            title: 'Reverse Auctions',
            description: 'Run competitive bidding events to achieve best pricing',
            icon: <TrendingUp className="h-4 w-4 text-green-600" />,
            status: 'beta',
        },
        {
            id: 'strategic-sourcing',
            title: 'Strategic Sourcing',
            description: 'Develop long-term sourcing strategies and supplier relationships',
            icon: <Target className="h-4 w-4 text-purple-600" />,
            link: '/procurement/strategic-sourcing',
            status: 'active',
        },
    ];

    const approvalFeatures: FeatureCard[] = [
        {
            id: 'multi-level-approvals',
            title: 'Multi-Level Approval Workflows',
            description: 'Configure approval chains based on amount, category, or department',
            icon: <GitBranch className="h-4 w-4 text-blue-600" />,
            link: '/procurement/approvals',
            status: 'active',
        },
        {
            id: 'delegation',
            title: 'Approval Delegation',
            description: 'Set up out-of-office delegation for approval continuity',
            icon: <Users className="h-4 w-4 text-green-600" />,
            status: 'active',
        },
        {
            id: 'mobile-approvals',
            title: 'Mobile Approvals',
            description: 'Approve purchase orders and requisitions from any device',
            icon: <Zap className="h-4 w-4 text-yellow-600" />,
            status: 'active',
        },
    ];

    const riskFeatures: FeatureCard[] = [
        {
            id: 'risk-scoring',
            title: 'Supplier Risk Scoring',
            description: 'Automated risk assessment based on financial, operational, and compliance factors',
            icon: <AlertTriangle className="h-4 w-4 text-red-600" />,
            link: '/procurement/risk-management',
            status: 'active',
        },
        {
            id: 'credit-monitoring',
            title: 'Credit Monitoring',
            description: 'Track supplier financial health and creditworthiness',
            icon: <Activity className="h-4 w-4 text-orange-600" />,
            status: 'beta',
        },
        {
            id: 'supply-chain-risk',
            title: 'Supply Chain Risk Analysis',
            description: 'Identify and mitigate supply chain vulnerabilities',
            icon: <Shield className="h-4 w-4 text-indigo-600" />,
            status: 'active',
        },
    ];

    const savingsFeatures: FeatureCard[] = [
        {
            id: 'savings-dashboard',
            title: 'Savings Dashboard',
            description: 'Real-time visibility into procurement cost savings and avoidance',
            icon: <Banknote className="h-4 w-4 text-green-600" />,
            link: '/procurement/savings-tracker',
            status: 'active',
        },
        {
            id: 'negotiation-tracking',
            title: 'Negotiation Tracking',
            description: 'Track price reductions and value improvements from negotiations',
            icon: <Percent className="h-4 w-4 text-blue-600" />,
            status: 'active',
        },
        {
            id: 'benchmark-analysis',
            title: 'Price Benchmarking',
            description: 'Compare pricing against market benchmarks and historical data',
            icon: <BarChart3 className="h-4 w-4 text-purple-600" />,
            status: 'active',
        },
    ];

    const spendFeatures: FeatureCard[] = [
        {
            id: 'spend-analytics',
            title: 'Spend Analytics Dashboard',
            description: 'Deep insights into procurement spending patterns and trends',
            icon: <PieChart className="h-4 w-4 text-blue-600" />,
            link: '/procurement/spend-analysis',
            status: 'active',
        },
        {
            id: 'category-analysis',
            title: 'Category Analysis',
            description: 'Detailed breakdown of spending by category and subcategory',
            icon: <BarChart3 className="h-4 w-4 text-green-600" />,
            link: '/procurement/category-management',
            status: 'active',
        },
        {
            id: 'vendor-consolidation',
            title: 'Vendor Consolidation Opportunities',
            description: 'Identify opportunities to consolidate spending with fewer vendors',
            icon: <Users className="h-4 w-4 text-purple-600" />,
            status: 'active',
        },
    ];

    const getStatusBadge = (status?: string) => {
        switch (status) {
            case 'active':
                return <Badge className="bg-green-100 text-green-700 border-green-200">Active</Badge>;
            case 'beta':
                return <Badge className="bg-yellow-100 text-yellow-700 border-yellow-200">Beta</Badge>;
            case 'coming-soon':
                return <Badge className="bg-gray-100 text-gray-700 border-gray-200">Coming Soon</Badge>;
            default:
                return null;
        }
    };

    const renderFeatureCards = (features: FeatureCard[]) => (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {features.map((feature) => (
                <Card key={feature.id}>
                    <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                            <div className="p-2 bg-gray-100 rounded-lg">{feature.icon}</div>
                            {getStatusBadge(feature.status)}
                        </div>
                        <CardTitle className="text-base mt-3">{feature.title}</CardTitle>
                        <CardDescription>{feature.description}</CardDescription>
                    </CardHeader>
                    <CardContent>
                        {feature.link && (
                            <Link href={feature.link}>
                                <Button variant="outline" className="w-full">
                                    Explore Feature
                                    <ArrowRight className="h-4 w-4 ml-2" />
                                </Button>
                            </Link>
                        )}
                    </CardContent>
                </Card>
            ))}
        </div>
    );

    if (loading) {
        return (
            <div className="w-full p-3 flex items-center justify-center min-h-[400px]">
                <div className="flex flex-col items-center gap-2">
                    <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
                    <p className="text-gray-600">Loading advanced features...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="p-3">
            <div className="max-w-7xl mx-auto space-y-2">
                {/* Header */}
                <div className="mb-2">
                    <div className="flex items-center gap-3 mb-2">
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900">Advanced Procurement Features</h1>
                            <p className="text-gray-600">Procurement capabilities</p>
                        </div>
                    </div>
                </div>

                {/* Quick Stats — live procurement KPIs */}
                {kpiError && (
                    <div className="mb-2 flex items-center gap-2 text-sm text-red-600">
                        <AlertCircle className="h-4 w-4" /> {kpiError}
                    </div>
                )}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                    <Card className="bg-primary-600 text-white">
                        <CardContent className="pt-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-blue-100 text-sm">Purchase Orders</p>
                                    <p className="text-xl font-semibold">{kpis ? kpis.purchaseOrders : '—'}</p>
                                </div>
                                <CheckCircle2 className="h-5 w-5 text-blue-200" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="bg-green-600 text-white">
                        <CardContent className="pt-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-green-100 text-sm">Total Spend</p>
                                    <p className="text-xl font-semibold">{kpis ? formatSpend(kpis.totalSpend) : '—'}</p>
                                </div>
                                <Banknote className="h-5 w-5 text-green-200" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="bg-primary-600 text-white">
                        <CardContent className="pt-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-purple-100 text-sm">Active Vendors</p>
                                    <p className="text-xl font-semibold">{kpis ? kpis.vendors : '—'}</p>
                                </div>
                                <Users className="h-5 w-5 text-purple-200" />
                            </div>
                        </CardContent>
                    </Card>
                    <Card className="bg-orange-600 text-white">
                        <CardContent className="pt-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-orange-100 text-sm">Open RFQs</p>
                                    <p className="text-xl font-semibold">{kpis ? kpis.rfqs : '—'}</p>
                                </div>
                                <Shield className="h-5 w-5 text-orange-200" />
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs for Feature Categories */}
                <Tabs defaultValue="all" className="w-full">
                    <TabsList className="grid grid-cols-4 lg:grid-cols-8 mb-3">
                        <TabsTrigger value="all">All</TabsTrigger>
                        <TabsTrigger value="portal">Portal</TabsTrigger>
                        <TabsTrigger value="contracts">Contracts</TabsTrigger>
                        <TabsTrigger value="sourcing">Sourcing</TabsTrigger>
                        <TabsTrigger value="approvals">Approvals</TabsTrigger>
                        <TabsTrigger value="risk">Risk</TabsTrigger>
                        <TabsTrigger value="savings">Savings</TabsTrigger>
                        <TabsTrigger value="spend">Spend</TabsTrigger>
                    </TabsList>

                    <TabsContent value="all" className="space-y-2">
                        <section id="portal" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Supplier Portal
                            </h2>
                            {renderFeatureCards(portalFeatures)}
                        </section>

                        <section id="contracts" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                <FileCheck className="h-4 w-4 text-indigo-600" />
                                Contract Compliance
                            </h2>
                            {renderFeatureCards(contractFeatures)}
                        </section>

                        <section id="sourcing" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Sourcing Events
                            </h2>
                            {renderFeatureCards(sourcingFeatures)}
                        </section>

                        <section id="approvals" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Approval Workflows
                            </h2>
                            {renderFeatureCards(approvalFeatures)}
                        </section>

                        <section id="risk" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                <AlertTriangle className="h-4 w-4 text-red-600" />
                                Supplier Risk Scoring
                            </h2>
                            {renderFeatureCards(riskFeatures)}
                        </section>

                        <section id="savings" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Savings Tracking
                            </h2>
                            {renderFeatureCards(savingsFeatures)}
                        </section>

                        <section id="spend" className="scroll-mt-20">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Spend Analytics
                            </h2>
                            {renderFeatureCards(spendFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="portal">
                        <section id="portal">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Supplier Portal
                            </h2>
                            {renderFeatureCards(portalFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="contracts">
                        <section id="contracts">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                <FileCheck className="h-4 w-4 text-indigo-600" />
                                Contract Compliance
                            </h2>
                            {renderFeatureCards(contractFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="sourcing">
                        <section id="sourcing">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Sourcing Events
                            </h2>
                            {renderFeatureCards(sourcingFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="approvals">
                        <section id="approvals">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Approval Workflows
                            </h2>
                            {renderFeatureCards(approvalFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="risk">
                        <section id="risk">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                <AlertTriangle className="h-4 w-4 text-red-600" />
                                Supplier Risk Scoring
                            </h2>
                            {renderFeatureCards(riskFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="savings">
                        <section id="savings">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Savings Tracking
                            </h2>
                            {renderFeatureCards(savingsFeatures)}
                        </section>
                    </TabsContent>

                    <TabsContent value="spend">
                        <section id="spend">
                            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Spend Analytics
                            </h2>
                            {renderFeatureCards(spendFeatures)}
                        </section>
                    </TabsContent>
                </Tabs>

                {/* Feature Request Section */}
                <Card className="mt-3 bg-gray-900 text-white">
                    <CardContent className="py-8">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="flex-shrink-0 text-gray-400">
                                    <Settings className="h-4 w-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-semibold">Need a Custom Feature?</h3>
                                    <p className="text-gray-300 mt-1">
                                        Contact our team to discuss custom procurement solutions tailored to your needs
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/support/tickets/create"
                                className={buttonVariants({ variant: 'ghost' })}
                            >
                                Request Feature
                                <ArrowRight />
                            </Link>
                        </div>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}
