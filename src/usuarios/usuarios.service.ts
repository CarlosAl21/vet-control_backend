import { Injectable, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { CreateUsuarioDto } from './dto/create-usuario.dto';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { Usuario } from './entities/usuario.entity';
import { Empresa } from 'src/empresas/entities/empresa.entity';
import { Equal, FindOptionsWhere, MoreThan, Repository } from 'typeorm';
import { Requester } from 'src/auth/user-access';
import { Role } from 'src/auth/enums/role.enum';
import * as bcrypt from 'bcryptjs';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';


@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(Usuario)
    private readonly usuarioRepository: Repository<Usuario>,){
    console.log('Servicio de usuarios inicializado');
  }

  private validarEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  private validarTelefonoEcuador(telefono: string): boolean {
    // Formato para Ecuador:
    // Móviles: empiezan con 09 y tienen 10 dígitos
    // Convencionales: empiezan con 02, 03, 04, etc. y tienen también 9 dígitos
    const telefonoRegex = /^(09\d{8}|0[2-7]\d{7})$/;
    return telefonoRegex.test(telefono);
  }

  async validateUser(email: string, pass: string): Promise<Usuario|any> {
    const credentials = await this.findPasswordHash({ email });
    if (!credentials || !(await bcrypt.compare(pass, credentials.contraseña))) {
      return null;
    }
    return this.findOneWithEmpresa(credentials.id_usuario);
  }

  /** contraseña is select: false, so it has to be requested explicitly. */
  private findPasswordHash(where: FindOptionsWhere<Usuario>) {
    return this.usuarioRepository.findOne({
      where,
      select: { id_usuario: true, contraseña: true },
    });
  }

  async findOneWithEmpresa(id: string): Promise<Usuario | null> {
    return this.usuarioRepository.findOne({ where: { id_usuario: id }, relations: ['id_empresa'] });
  }

  /** Returns the user's current token_version, or null when the user does not exist. */
  async getTokenVersion(id: string): Promise<number | null> {
    const usuario = await this.usuarioRepository.findOne({
      where: { id_usuario: id },
      select: { id_usuario: true, token_version: true },
    });
    return usuario ? usuario.token_version : null;
  }

  /** Invalidates every JWT previously issued to the user. */
  async incrementTokenVersion(id: string): Promise<void> {
    await this.usuarioRepository.increment({ id_usuario: id }, 'token_version', 1);
  }

  async saveResetToken(email: string, token: string) {
  const usuario = await this.usuarioRepository.findOne({ where: { email } });
  if (!usuario) return false;
  usuario.resetPasswordToken = token;
  usuario.resetPasswordExpires = new Date(Date.now() + 60 * 60 * 1000); // 1 hora de validez
  await this.usuarioRepository.save(usuario);
  return true;
}

async resetPasswordWithToken(token: string, newPassword: string) {
  const usuario = await this.usuarioRepository.findOne({
    where: {
      resetPasswordToken: token,
      resetPasswordExpires: MoreThan(new Date()),
    },
  });
  if (!usuario) return false;
  usuario.contraseña = await bcrypt.hash(newPassword, 10);
  usuario.resetPasswordToken = null;
  usuario.resetPasswordExpires = null;
  await this.usuarioRepository.save(usuario);
  await this.incrementTokenVersion(usuario.id_usuario);
  return true;
}

  async create(createUsuarioDto: CreateUsuarioDto) {
    try {
      if (!this.validarEmail(createUsuarioDto.email)) {
        throw new BadRequestException('El email no es válido');
      }
      const existingUser = await this.usuarioRepository.findOne({ where: { email: createUsuarioDto.email } });
      if (existingUser) {
        throw new ConflictException('El email ya está en uso');
      }
      if (createUsuarioDto.telefono && !this.validarTelefonoEcuador(createUsuarioDto.telefono)) {
        throw new BadRequestException('El teléfono no es válido');
      }
      const { id_empresa, ...rest } = createUsuarioDto;
      let empresa: Empresa | undefined;
      if (id_empresa) {
        const foundEmpresa = await this.usuarioRepository.manager.findOne<Empresa>('Empresa', { where: { id_empresa } });
        if (!foundEmpresa) {
          throw new NotFoundException('Empresa no encontrada');
        }
        empresa = foundEmpresa;
      }
      const nuevoUsuario = this.usuarioRepository.create({ ...rest, id_empresa: empresa });
      const { contraseña, ...usuarioGuardado } = await this.usuarioRepository.save(nuevoUsuario);
      return usuarioGuardado;
      
    } catch (error) {
      console.error('Error al crear el usuario:', error);
      // Si ya es una excepción de Nest, relánzala
      if (error instanceof BadRequestException || error instanceof ConflictException || error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al crear el usuario');
    }
  }

  async findAll(empresaId: string) {
    const usuarios = await this.usuarioRepository.find({
      where: { id_empresa: Equal(empresaId) },
      relations: ['id_empresa'],
    });
    return usuarios.map(({ contraseña, ...rest}) => rest); // Excluir la contraseña del resultado;
  }

  /**
   * A plain usuario only ever reaches their own record; anyone else answers 404
   * (the same answer as a foreign record) so existence is not leaked.
   */
  async findOne(id: string, requester: Requester) {
    try {
      const isSelf = requester.userId === id;
      if (!isSelf && requester.rol !== Role.ADMIN) {
        throw new NotFoundException('Usuario no encontrado');
      }
      if (!isSelf) {
        await this.assertWithinClinic(id, requester);
      }
      const usuario = await this.usuarioRepository.findOne({ where: { id_usuario: id }, relations: ['id_empresa'] });
      if (!usuario) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const { contraseña, ...rest } = usuario;
      return rest; // Excluir la contraseña del resultado;
    } catch (error) {
      console.error('Error al encontrar el usuario:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al encontrar el usuario');
    }
  }

  /**
   * A plain usuario may update their own profile, never their rol or empresa;
   * only an admin may touch another account. The current password is only
   * verified when users change their own password; an admin resetting another
   * user's password is exempt.
   */
  async update(id: string, updateUsuarioDto: UpdateUsuarioDto, requester: Requester) {
    try {
      const isSelf = requester.userId === id;
      const isAdmin = requester.rol === Role.ADMIN;
      if (!isSelf && !isAdmin) {
        throw new NotFoundException('Usuario no encontrado');
      }
      if (!isSelf) {
        await this.assertWithinClinic(id, requester);
      }
      if (isSelf && !isAdmin && (updateUsuarioDto.rol !== undefined || updateUsuarioDto.id_empresa !== undefined)) {
        throw new ForbiddenException('No puedes cambiar tu rol ni tu empresa');
      }
      const usuario = await this.usuarioRepository.findOneBy({ id_usuario: id });
      if (!usuario) throw new NotFoundException('Usuario no encontrado');

      if (updateUsuarioDto.email && !this.validarEmail(updateUsuarioDto.email)) {
        throw new BadRequestException('El email no es válido');
      }

      if (updateUsuarioDto.telefono && !this.validarTelefonoEcuador(updateUsuarioDto.telefono)) {
        throw new BadRequestException('El teléfono no es válido');
      }

      // Preparar datos para actualizar, excluyendo currentPassword
      let updateData: any = { ...updateUsuarioDto };
      delete updateData.currentPassword; // Remover currentPassword de los datos de actualización

      if (updateUsuarioDto.contraseña) {
        const changingOtherUser = !isSelf;
        if (!changingOtherUser) {
          if (!updateUsuarioDto.currentPassword) {
            throw new BadRequestException('La contraseña actual es requerida');
          }

          const credentials = await this.findPasswordHash({ id_usuario: id });
          if (!credentials) {
            throw new NotFoundException('Usuario no encontrado');
          }
          const isPasswordValid = await bcrypt.compare(
            updateUsuarioDto.currentPassword,
            credentials.contraseña,
          );
          if (!isPasswordValid) {
            throw new UnauthorizedException('Contraseña actual incorrecta');
          }
        }

        // Hashear la nueva contraseña
        updateData.contraseña = await bcrypt.hash(updateUsuarioDto.contraseña, 10);
      }

      if (updateUsuarioDto.id_empresa) {
        const empresa = await this.usuarioRepository.manager.findOne('Empresa', {
          where: { id_empresa: updateUsuarioDto.id_empresa },
        });
        if (!empresa) throw new NotFoundException('Empresa no encontrada');
        updateData.id_empresa = empresa;
      }

      // Realizar la actualización en la base de datos
      await this.usuarioRepository.update(id, updateData);

      // A password change revokes every existing session
      if (updateUsuarioDto.contraseña) {
        await this.incrementTokenVersion(id);
      }

      // Obtener el usuario actualizado para retornarlo (sin la contraseña)
      const usuarioActualizado = await this.usuarioRepository.findOne({ 
        where: { id_usuario: id }, 
        relations: ['id_empresa'] 
      });
      
      if (!usuarioActualizado) {
        throw new NotFoundException('Usuario no encontrado');
      }
      const { contraseña, ...rest } = usuarioActualizado;
      return rest;

    } catch (error) {
      console.error('Error al actualizar el usuario:', error);
      if (
        error instanceof NotFoundException ||
        error instanceof BadRequestException ||
        error instanceof UnauthorizedException ||
        error instanceof ForbiddenException
      ) {
        throw error;
      }
      throw new InternalServerErrorException('Error al actualizar el usuario');
    }
  }

  async remove(id: string, requester: Requester) {
    try {
      if (requester.userId !== id) {
        await this.assertWithinClinic(id, requester);
      }
      const usuario = await this.usuarioRepository.findOneBy({ id_usuario: id });
      if (!usuario) {
        throw new NotFoundException('Usuario no encontrado');
      }
      await this.usuarioRepository.delete(id);
    } catch (error) {
      console.error('Error al eliminar el usuario:', error);
      if (error instanceof NotFoundException) {
        throw error;
      }
      throw new InternalServerErrorException('Error al eliminar el usuario');
    }
  }

  /**
   * An admin reaches the staff of their own clinic and the owners that are a
   * cliente of it; any other user answers 404 like a missing one. Owners carry
   * no empresa of their own, so their clinic is the one of their cliente rows.
   */
  private async assertWithinClinic(id: string, requester: Requester): Promise<void> {
    if (!requester.empresaId) {
      throw new NotFoundException('Usuario no encontrado');
    }
    const reachable = await this.usuarioRepository
      .createQueryBuilder('usuario')
      .leftJoin('usuario.clientes', 'cliente')
      .where('usuario.id_usuario = :id', { id })
      .andWhere('(usuario.id_empresa = :empresaId OR cliente.id_empresa = :empresaId)', {
        empresaId: requester.empresaId,
      })
      .getCount();
    if (!reachable) {
      throw new NotFoundException('Usuario no encontrado');
    }
  }
}
