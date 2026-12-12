"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  type TOutput as AboutConfigurationOutput,
  schema as AboutConfigurationSchema,
} from "@/configuration/about";
import {
  type TOutput as BlogConfigurationOutput,
  schema as BlogConfigurationSchema,
} from "@/configuration/blog";
import {
  type TOutput as BlogsConfigurationOutput,
  schema as BlogsConfigurationSchema,
} from "@/configuration/blogs";
import {
  type TOutput as CoreConfigurationOutput,
  schema as CoreConfigurationSchema,
} from "@/configuration/core";
import {
  type TOutput as GalleryConfigurationOutput,
  schema as GalleryConfigurationSchema,
} from "@/configuration/gallery";
import {
  type TOutput as HomeConfigurationOutput,
  schema as HomeConfigurationSchema,
} from "@/configuration/home";
import {
  type TOutput as JourneyConfigurationOutput,
  schema as JourneyConfigurationSchema,
} from "@/configuration/journey";
import {
  type TOutput as NavigationConfigurationOutput,
  schema as NavigationConfigurationSchema,
} from "@/configuration/navigation";
import {
  type TOutput as ProjectsConfigurationOutput,
  schema as ProjectsConfigurationSchema,
} from "@/configuration/projects";
import {
  type TOutput as QuickLinksConfigurationOutput,
  schema as QuickLinksConfigurationSchema,
} from "@/configuration/quickLinks";
import {
  type TOutput as ServicesConfigurationOutput,
  schema as ServicesConfigurationSchema,
} from "@/configuration/services";
import {
  type TOutput as SkillsConfigurationOutput,
  schema as SkillsConfigurationSchema,
} from "@/configuration/skills";
import {
  type TOutput as TestimonialsConfigurationOutput,
  schema as TestimonialsConfigurationSchema,
} from "@/configuration/testimonials";
import { useGitHubPatAuth } from "@/hooks/useGitHubPatAuth";
import { ChildLockActiveError } from "@/lib/childLock";
import { getGitHubFileContent, uploadGitHubFiles } from "@/lib/gitHub";
import { serializeConfiguration } from "@/migrations/configurationVersions";

export enum Identifier {
  Core = "core",
  Navigation = "navigation",
  Home = "home",
  About = "about",
  Journey = "journey",
  Projects = "projects",
  Skills = "skills",
  Testimonials = "testimonials",
  Gallery = "gallery",
  QuickLinks = "quickLinks",
  Blogs = "blogs",
  Blog = "blog",
  Services = "services",
}

type ConfigurationModelMap = {
  [Identifier.Core]: CoreConfigurationOutput;
  [Identifier.Navigation]: NavigationConfigurationOutput;
  [Identifier.Home]: HomeConfigurationOutput;
  [Identifier.About]: AboutConfigurationOutput;
  [Identifier.Journey]: JourneyConfigurationOutput;
  [Identifier.Projects]: ProjectsConfigurationOutput;
  [Identifier.Skills]: SkillsConfigurationOutput;
  [Identifier.Testimonials]: TestimonialsConfigurationOutput;
  [Identifier.Gallery]: GalleryConfigurationOutput;
  [Identifier.QuickLinks]: QuickLinksConfigurationOutput;
  [Identifier.Blogs]: BlogsConfigurationOutput;
  [Identifier.Blog]: BlogConfigurationOutput;
  [Identifier.Services]: ServicesConfigurationOutput;
};

type ConfigQuery = Record<string, string | number | null>;
type ConfigurationModel<K extends Identifier> = ConfigurationModelMap[K];
type ConfigHookResult<T extends Identifier> = {
  config: ConfigurationModel<T> | undefined;
  isLoadingConfig: boolean;
  saveConfig: (config: ConfigurationModel<T>) => Promise<void>;
  isSavingConfig: boolean;
};

const configurationPaths: Record<Identifier, (query?: ConfigQuery) => string> =
  {
    [Identifier.Core]: (_) => `public/config/core.json`,
    [Identifier.Navigation]: (_) => `public/config/navigation.json`,
    [Identifier.Home]: (_) => `public/config/home.json`,
    [Identifier.About]: (_) => `public/config/about.json`,
    [Identifier.Journey]: (_) => `public/config/journey.json`,
    [Identifier.Projects]: (_) => `public/config/projects.json`,
    [Identifier.Skills]: (_) => `public/config/skills.json`,
    [Identifier.Testimonials]: (_) => `public/config/testimonials.json`,
    [Identifier.Gallery]: (_) => `public/config/gallery.json`,
    [Identifier.QuickLinks]: (_) => `public/config/quick-links.json`,
    [Identifier.Blogs]: (_) => `public/config/blogs.json`,
    [Identifier.Blog]: (query) =>
      `public/config/blogs/${query ? query.id : "empty"}.json`,
    [Identifier.Services]: (_) => `public/config/services.json`,
  };

const configurationSchemas = {
  [Identifier.Core]: CoreConfigurationSchema,
  [Identifier.Navigation]: NavigationConfigurationSchema,
  [Identifier.Home]: HomeConfigurationSchema,
  [Identifier.About]: AboutConfigurationSchema,
  [Identifier.Journey]: JourneyConfigurationSchema,
  [Identifier.Projects]: ProjectsConfigurationSchema,
  [Identifier.Skills]: SkillsConfigurationSchema,
  [Identifier.Testimonials]: TestimonialsConfigurationSchema,
  [Identifier.Gallery]: GalleryConfigurationSchema,
  [Identifier.QuickLinks]: QuickLinksConfigurationSchema,
  [Identifier.Blogs]: BlogsConfigurationSchema,
  [Identifier.Blog]: BlogConfigurationSchema,
  [Identifier.Services]: ServicesConfigurationSchema,
};

export function useConfig<T extends Identifier>(
  configIdentifier: T,
  query?: ConfigQuery,
): ConfigHookResult<T> {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: [configIdentifier, query],
    queryFn: async () =>
      await getConfig(
        configIdentifier,
        query,
        gitHubPat,
        gitHubSession?.repository?.full_name || "",
      ),
    refetchOnWindowFocus: false,
  });

  const { gitHubPat, gitHubSession } = useGitHubPatAuth();

  const { mutateAsync, isPending } = useMutation({
    mutationKey: [configIdentifier, query],
    mutationFn: async (newConfig: ConfigurationModel<T>) =>
      await saveConfig(
        configIdentifier,
        query,
        newConfig,
        gitHubPat,
        gitHubSession?.repository?.full_name || "",
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: [configIdentifier, query],
      });
      toast.success(`Config saved successfully: ${configIdentifier}`);
    },
    onError: async (error) => {
      if (error instanceof ChildLockActiveError) {
        toast.error(error.message);
        return;
      }

      const errorMessage =
        error instanceof Error
          ? error.message
          : typeof error === "string"
            ? error
            : `Failed to save ${configIdentifier} config.`;
      toast.error(errorMessage);
    },
  });

  return {
    config: data,
    isLoadingConfig: isLoading,
    saveConfig: mutateAsync,
    isSavingConfig: isPending,
  };
}

async function saveConfig<T extends Identifier>(
  configIdentifier: T,
  query: ConfigQuery | undefined,
  newConfig: ConfigurationModel<T>,
  gitHubPat: string | null,
  repo: string,
): Promise<void> {
  const configPathFunction = configurationPaths[configIdentifier];
  const filePath = configPathFunction(query);
  const content = serializeConfiguration(configIdentifier, newConfig);
  await uploadGitHubFiles(
    gitHubPat ?? "",
    repo,
    filePath.substring(0, filePath.lastIndexOf("/")),
    [
      {
        name: filePath.substring(filePath.lastIndexOf("/") + 1),
        content,
      },
    ],
  );
}

async function getConfig<T extends Identifier>(
  configIdentifier: T,
  query: ConfigQuery | undefined,
  gitHubPat: string | null,
  repo: string,
): Promise<ConfigurationModel<T>> {
  const configPathFunction = configurationPaths[configIdentifier];
  const filePath = configPathFunction(query);
  const response = await getGitHubFileContent(gitHubPat ?? "", repo, filePath);

  return configurationSchemas[configIdentifier].parse(
    JSON.parse(response).configuration,
  ) as ConfigurationModel<T>;
}
