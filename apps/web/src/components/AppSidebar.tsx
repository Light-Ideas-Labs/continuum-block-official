"use client";

import { useClerk, useUser } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import React from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  BookOpen,
  Briefcase,
  DollarSign,
  LogOut,
  PanelLeft,
  Settings,
  User,
  Users,
  Trophy,
  LayoutDashboard,
  Award,
  ListChecks,
  ClipboardList,
  CalendarDays,
  Video,
  NotebookPen,
  MessageSquare,
  FolderOpen,
  Download,
  CreditCard,
} from "lucide-react";
import Loading from "./Loading";
import Image from "next/image";
import { cn } from "@/lib/utils";
import Link from "next/link";

const AppSidebar = () => {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const pathname = usePathname();
  const { toggleSidebar, state } = useSidebar();

  const isCollapsed = state === "collapsed";

  const navSections = {
    student: [
      {
        label: "Overview",
        items: [
          { icon: LayoutDashboard, label: "Dashboard", href: "/user/dashboard" },
          { icon: Trophy, label: "Progress", href: "/user/progress" },
          { icon: Award, label: "Certificates", href: "/user/certificates" },
          { icon: ListChecks, label: "Quiz Attempts", href: "/user/quiz-attempts" },
        ],
      },
      {
        label: "Learning",
        items: [
          { icon: BookOpen, label: "Courses", href: "/user/courses" },
          { icon: Briefcase, label: "Bootcamps", href: "/user/bootcamps" },
          { icon: Users, label: "Classes", href: "/user/classes" },
          { icon: CalendarDays, label: "Schedule", href: "/user/schedule" },
          { icon: ClipboardList, label: "Assignments", href: "/user/assignments" },
          { icon: Video, label: "Recordings", href: "/user/recordings" },
          { icon: MessageSquare, label: "Discussions", href: "/user/discussions" },
          { icon: FolderOpen, label: "Resources", href: "/user/resources" },
          { icon: Download, label: "Downloads", href: "/user/downloads" },
          { icon: NotebookPen, label: "Notes", href: "/user/notes" },
        ],
      },
      {
        label: "Account",
        items: [
          { icon: CreditCard, label: "Billing", href: "/user/billing" },
          { icon: User, label: "Profile", href: "/user/profile" },
          { icon: Settings, label: "Settings", href: "/user/settings" },
        ],
      },
    ],
    teacher: [
      {
        label: "Overview",
        items: [
          { icon: LayoutDashboard, label: "Dashboard", href: "/teacher/dashboard" },
          { icon: ListChecks, label: "Quiz Attempts", href: "/teacher/quiz-attempts" },
          { icon: Award, label: "Certificates", href: "/teacher/certificates" },
        ],
      },
      {
        label: "Teaching",
        items: [
          { icon: Users, label: "Students", href: "/teacher/students" },
          { icon: BookOpen, label: "Courses", href: "/teacher/courses" },
          { icon: Briefcase, label: "Bootcamps", href: "/teacher/bootcamps" },
        ],
      },
      {
        label: "Account",
        items: [
          { icon: DollarSign, label: "Billing", href: "/teacher/billing" },
          { icon: User, label: "Profile", href: "/teacher/profile" },
          { icon: Settings, label: "Settings", href: "/teacher/settings" },
        ],
      },
    ],
  };

  if (!isLoaded) return <Loading />;
  if (!user) return <div>User not found</div>;

  const userType =
    (user.publicMetadata.userType as "student" | "teacher") || "student";
  const currentNavSections = navSections[userType];

  return (
    <TooltipProvider delayDuration={100}>
      <Sidebar
        collapsible="icon"
        style={{ height: "100vh" }}
        className="bg-customgreys-primarybg border-none shadow-lg"
      >
        {/* ================= HEADER ================= */}
        <SidebarHeader>
          <SidebarMenu className="app-sidebar__menu">
            <SidebarMenuItem>
              <SidebarMenuButton
                size="lg"
                onClick={() => toggleSidebar()}
                className="group hover:bg-customgreys-secondarybg"
              >
                <div className="app-sidebar__logo-container group">
                  <div className="app-sidebar__logo-wrapper">
                    {/* 🔥 LOGO: only show when collapsed */}
                    {isCollapsed && (
                      <Image
                        src="/continuum-block-logo.jpeg"
                        alt="logo"
                        width={25}
                        height={20}
                        className="app-sidebar__logo"
                      />
                    )}

                    {/* 🔥 TEXT: only show when expanded */}
                    {!isCollapsed && (
                      <p className="app-sidebar__title">
                        Continuum Block
                      </p>
                    )}
                  </div>

                  <PanelLeft className="app-sidebar__collapse-icon" />
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>

        {/* ================= CONTENT ================= */}
        <SidebarContent>
          {currentNavSections.map((section) => (
            <SidebarMenu key={section.label} className="app-sidebar__nav-menu">
              {!isCollapsed && (
                <p className="app-sidebar__nav-section-label">{section.label}</p>
              )}
              {section.items.map((link) => {
                const isActive = pathname.startsWith(link.href);

                return (
                  <SidebarMenuItem
                    key={link.href}
                    className={cn(
                      "app-sidebar__nav-item",
                      isActive && "bg-customgreys-secondarybg"
                    )}
                  >
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SidebarMenuButton
                          asChild
                          className={cn(
                            "app-sidebar__nav-button",
                            !isActive && "text-customgreys-dirtyGrey"
                          )}
                        >
                          <Link
                            href={link.href}
                            className="app-sidebar__nav-link"
                            scroll={false}
                          >
                            <link.icon
                              className={cn(
                                "size-[18px] shrink-0",
                                isActive ? "text-white-50" : "text-customgreys-dirtyGrey"
                              )}
                            />

                            {/* 🔥 TEXT hidden when collapsed */}
                            {!isCollapsed && (
                              <span
                                className={cn(
                                  "app-sidebar__nav-text",
                                  isActive
                                    ? "text-white-50"
                                    : "text-gray-500"
                                )}
                              >
                                {link.label}
                              </span>
                            )}
                          </Link>
                        </SidebarMenuButton>
                      </TooltipTrigger>

                      {/* 🔥 TOOLTIP only when collapsed */}
                      {isCollapsed && (
                        <TooltipContent side="right">
                          {link.label}
                        </TooltipContent>
                      )}
                    </Tooltip>

                    {isActive && (
                      <div className="app-sidebar__active-indicator" />
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          ))}
        </SidebarContent>

        {/* ================= FOOTER ================= */}
        <SidebarFooter>
          <SidebarMenu>
            <SidebarMenuItem>
              <Tooltip>
                <TooltipTrigger asChild>
                  <SidebarMenuButton asChild>
                    <button
                      onClick={() => signOut()}
                      className="app-sidebar__signout"
                    >
                      <LogOut className="mr-2 h-6 w-6" />

                      {!isCollapsed && <span>Sign out</span>}
                    </button>
                  </SidebarMenuButton>
                </TooltipTrigger>

                {isCollapsed && (
                  <TooltipContent side="right">
                    Sign out
                  </TooltipContent>
                )}
              </Tooltip>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
    </TooltipProvider>
  );
};

export default AppSidebar;