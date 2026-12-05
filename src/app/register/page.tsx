'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { AuthShell } from '@/components/auth/auth-shell';
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useAuth, useUser, useFirestore } from '@/firebase';
import { setDocumentNonBlocking } from '@/firebase/non-blocking-updates';
import { initiateEmailSignUp, initiateGoogleSignIn } from '@/firebase/non-blocking-login';
import { doc } from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { useToast } from '@/hooks/use-toast';
import { trackEvent } from '@/lib/analytics';


const formSchema = z.object({
  firstName: z.string().min(1, { message: "First name is required." }),
  lastName: z.string().min(1, { message: "Last name is required." }),
  email: z.string().email({ message: "Invalid email address." }),
  password: z.string().min(6, { message: "Password must be at least 6 characters." }),
});


function GoogleIcon() {
  return (
    <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
  );
}

export default function RegisterPage() {
  const auth = useAuth();
  const firestore = useFirestore();
  const { user, isUserLoading } = useUser();
  const router = useRouter();
  const { toast } = useToast();

  function handleGoogleSignIn() {
    if (!auth) {
      toast({ variant: "destructive", title: "Auth unavailable", description: "Please try again." });
      return;
    }
    initiateGoogleSignIn(auth, firestore ?? undefined);
  }

  const pendingData = useRef<{ firstName: string, lastName: string } | null>(null);
  const userCreationTriggered = useRef(false);
  const signupEventTracked = useRef(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      password: "",
    },
  });

  function onSubmit(values: z.infer<typeof formSchema>) {
    if (!auth) {
      toast({
        variant: "destructive",
        title: "Uh oh! Something went wrong.",
        description: "Authentication service is not available. Please try again later.",
      });
      return;
    };
    pendingData.current = { firstName: values.firstName, lastName: values.lastName };
    userCreationTriggered.current = true;
    initiateEmailSignUp(auth, values.email, values.password);
  }

  useEffect(() => {
    const createdAt = user?.metadata.creationTime;
    const lastSignInAt = user?.metadata.lastSignInTime;
    if (!isUserLoading && user && !signupEventTracked.current && createdAt && createdAt === lastSignInAt) {
      const method = user.providerData.some((provider) => provider.providerId === 'google.com')
        ? 'google'
        : 'email';
      trackEvent('user_signed_up', { method });
      signupEventTracked.current = true;
    }
  }, [user, isUserLoading]);

  useEffect(() => {
    if (user && userCreationTriggered.current && pendingData.current && firestore) {
      const userRef = doc(firestore, 'users', user.uid);
      const userData = {
        id: user.uid,
        firstName: pendingData.current.firstName,
        lastName: pendingData.current.lastName,
        email: user.email,
      };
      setDocumentNonBlocking(userRef, userData, { merge: true });

      // Update the Firebase Auth displayName so it shows up immediately in the UI
      updateProfile(user, {
        displayName: `${pendingData.current.firstName} ${pendingData.current.lastName}`.trim()
      }).catch(console.error);

      pendingData.current = null;
      userCreationTriggered.current = false;

      router.push('/dashboard');
    }
  }, [user, firestore, router]);

  useEffect(() => {
    if (user && !isUserLoading) {
      router.push('/dashboard');
    }
  }, [user, isUserLoading, router]);

  return (
    <AuthShell title="Create your account." description="Start with a clear view of the subscriptions you choose to track.">
          {/* Google Sign-In */}
          <Button
            id="google-signup-btn"
            type="button"
            variant="outline"
            className="mb-4 min-h-12 w-full border-[#363636] bg-[#101010] text-[#F5F5F0] hover:bg-[#1C1C1C] hover:text-[#F5F5F0]"
            onClick={handleGoogleSignIn}
          >
            <GoogleIcon />
            Continue with Google
          </Button>

          <div className="relative mb-4">
            <Separator />
              <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-[#141414] px-2 text-xs text-[#8E8E93]">
              or
            </span>
          </div>

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="firstName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>First name</FormLabel>
                      <FormControl>
                        <Input autoComplete="given-name" placeholder="Max" required className="min-h-12 border-[#363636] bg-[#101010] text-[#F5F5F0] placeholder:text-[#77777A]" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="lastName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Last name</FormLabel>
                      <FormControl>
                        <Input autoComplete="family-name" placeholder="Robinson" required className="min-h-12 border-[#363636] bg-[#101010] text-[#F5F5F0] placeholder:text-[#77777A]" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input
                        type="email"
                        autoComplete="email"
                        placeholder="m@example.com"
                        required
                        className="min-h-12 border-[#363636] bg-[#101010] text-[#F5F5F0] placeholder:text-[#77777A]"
                        {...field}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input id="password" type="password" autoComplete="new-password" className="min-h-12 border-[#363636] bg-[#101010] text-[#F5F5F0] placeholder:text-[#77777A]" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="min-h-12 w-full bg-[#F5F5F0] font-bold text-[#0D0D0D] hover:bg-[#E6E6DE]" disabled={form.formState.isSubmitting}>
                Create an account
              </Button>
            </form>
          </Form>
          <div className="mt-4 flex min-h-12 items-center justify-center text-center text-sm text-[#A7A7A1]">
            Already have an account?{' '}
            <Link href="/login" className="rounded-sm text-[#F5F5F0] underline decoration-[#666] underline-offset-4 hover:decoration-[#1EE3A8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1EE3A8]">
              Sign in
            </Link>
          </div>
    </AuthShell>
  );
}
